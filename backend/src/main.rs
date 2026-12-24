use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use hmac::{Hmac, Mac};
use sha2::Sha256;
use regex::Regex;
use sqlx::{postgres::{PgConnectOptions, PgPoolOptions}, types::Json as PgJson, PgPool};
use std::str::FromStr;
use axum::{
    extract::{ConnectInfo, DefaultBodyLimit, Multipart, Path, Query, State},
    http::{header, HeaderMap},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::HashMap, net::{IpAddr, SocketAddr}, sync::Arc, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};
use tokio::sync::Mutex;
use tower_http::{services::{ServeDir, ServeFile}, trace::TraceLayer};

const IK_API: &str = "https://api.imagekit.io/v1";
const IK_UPLOAD: &str = "https://upload.imagekit.io/api/v1/files/upload";
const COOKIE: &str = "vsh_admin";
const VISITOR: &str = "vsh_visitor";
const SITE_DEFAULT: &str = "__site_default__";

struct Config { ik_private: String, ik_endpoint: String, auth_secret: String, secure: bool }
#[derive(Clone)]
struct AppState { cfg: Arc<Config>, http: reqwest::Client, db: PgPool, fails: Arc<Mutex<(u32, Instant)>>, rl: Arc<Mutex<HashMap<String, (u32, Instant)>>> }

struct ApiErr(StatusCode, String);
impl IntoResponse for ApiErr {
    fn into_response(self) -> Response { (self.0, Json(json!({ "error": self.1 }))).into_response() }
}
fn err<E: std::fmt::Display>(code: StatusCode, e: E) -> ApiErr { ApiErr(code, e.to_string()) }
type R<T> = Result<T, ApiErr>;

fn now() -> usize { SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as usize }


/// Only allow simple absolute ImageKit paths such as /projects/FERRET
fn clean_path(p: &str) -> R<String> {
    let p = if p.is_empty() { "/" } else { p };
    let ok = p.starts_with('/') && !p.contains("..") && !p.contains("//")
        && p.chars().all(|c| c.is_ascii_alphanumeric() || " _-./".contains(c));
    if ok { Ok(p.trim_end_matches('/').to_string()).map(|x| if x.is_empty() { "/".into() } else { x }) } else { Err(err(StatusCode::BAD_REQUEST, "invalid path")) }
}
fn clean_name(n: &str) -> R<String> {
    let ok = !n.is_empty() && n.len() <= 80 && n.chars().all(|c| c.is_ascii_alphanumeric() || " _-.".contains(c)) && !n.contains("..");
    if ok { Ok(n.to_string()) } else { Err(err(StatusCode::BAD_REQUEST, "invalid name (letters, numbers, space, _ - . only)")) }
}

// ---------- auth (compatible with the v2 Express app: scrypt$salt$hash + HMAC-signed `vsh_admin` cookie) ----------
type HmacSha = Hmac<Sha256>;
fn sign(secret: &str, payload: &str) -> String { let mut m = HmacSha::new_from_slice(secret.as_bytes()).unwrap(); m.update(payload.as_bytes()); B64.encode(m.finalize().into_bytes()) }
fn ct_eq(a: &[u8], b: &[u8]) -> bool { a.len() == b.len() && a.iter().zip(b).fold(0u8, |x, (p, q)| x | (p ^ q)) == 0 }
fn rand_id() -> String { let mut b = [0u8; 16]; getrandom::getrandom(&mut b).unwrap(); B64.encode(b) }
fn issue_session(secret: &str, username: &str) -> String {
    let payload = B64.encode(json!({ "username": username, "exp": now() + 8 * 3600, "nonce": rand_id() }).to_string());
    format!("{payload}.{}", sign(secret, &payload))
}
fn read_session(secret: &str, token: &str) -> Option<String> {
    let (payload, sig) = token.split_once('.')?;
    if !ct_eq(sign(secret, payload).as_bytes(), sig.as_bytes()) { return None; }
    let v: Value = serde_json::from_slice(&B64.decode(payload).ok()?).ok()?;
    if v["exp"].as_u64()? < now() as u64 { return None; }
    v["username"].as_str().map(String::from)
}
fn require_admin(s: &AppState, jar: &CookieJar) -> R<String> {
    jar.get(COOKIE).and_then(|c| read_session(&s.cfg.auth_secret, c.value())).ok_or_else(|| err(StatusCode::UNAUTHORIZED, "Admin sign-in required."))
}
fn is_admin(s: &AppState, jar: &CookieJar) -> bool { require_admin(s, jar).is_ok() }
fn verify_scrypt(password: &str, stored: &str) -> bool {
    let mut it = stored.split('$');
    let (Some("scrypt"), Some(salt), Some(hash)) = (it.next(), it.next(), it.next()) else { return false };
    let (Ok(salt), Ok(expected)) = (B64.decode(salt), B64.decode(hash)) else { return false };
    let Ok(params) = scrypt::Params::new(14, 8, 1, expected.len()) else { return false }; // Node's scrypt defaults: N=16384, r=8, p=1
    let mut out = vec![0u8; expected.len()];
    scrypt::scrypt(password.as_bytes(), &salt, &params, &mut out).is_ok() && ct_eq(&out, &expected)
}
fn dberr(e: sqlx::Error) -> ApiErr { tracing::error!("db: {e}"); err(StatusCode::SERVICE_UNAVAILABLE, "Database unavailable.") }

#[derive(Deserialize)] struct Login { password: String, identifier: Option<String> }
async fn login(State(s): State<AppState>, jar: CookieJar, Json(b): Json<Login>) -> R<(CookieJar, Json<Value>)> {
    { let mut f = s.fails.lock().await; if f.1.elapsed() > Duration::from_secs(900) { *f = (0, Instant::now()); } if f.0 >= 8 { return Err(err(StatusCode::TOO_MANY_REQUESTS, "Too many attempts. Try again later.")); } }
    let row: Option<(String, String, String)> = sqlx::query_as("SELECT username, email, password_hash FROM admins ORDER BY id LIMIT 1").fetch_optional(&s.db).await.map_err(dberr)?;
    let ok = match row {
        Some((user, email, hash)) => {
            let who_ok = b.identifier.as_deref().map_or(true, |i| i.eq_ignore_ascii_case(&user) || i.eq_ignore_ascii_case(&email));
            let pw = b.password.clone();
            let _ = &user;
            who_ok && tokio::task::spawn_blocking(move || verify_scrypt(&pw, &hash)).await.unwrap_or(false)
        }
        None => false,
    };
    if !ok {
        let mut f = s.fails.lock().await; f.0 += 1; drop(f);
        tokio::time::sleep(Duration::from_millis(600)).await;
        return Err(err(StatusCode::UNAUTHORIZED, "Incorrect password"));
    }
    let user: String = sqlx::query_scalar("SELECT username FROM admins ORDER BY id LIMIT 1").fetch_one(&s.db).await.map_err(dberr)?;
    *s.fails.lock().await = (0, Instant::now());
    let c = Cookie::build((COOKIE, issue_session(&s.cfg.auth_secret, &user))).http_only(true).same_site(SameSite::Strict).path("/").secure(s.cfg.secure).max_age(time::Duration::hours(8)).build();
    Ok((jar.add(c), Json(json!({ "role": "admin" }))))
}
async fn logout(jar: CookieJar) -> (CookieJar, Json<Value>) { (jar.remove(Cookie::build(COOKIE).path("/").build()), Json(json!({ "ok": true }))) }
async fn me(State(s): State<AppState>, jar: CookieJar) -> Json<Value> { Json(json!({ "role": if is_admin(&s, &jar) { "admin" } else { "guest" } })) }

// ---------- ImageKit ----------
async fn ik_json(s: &AppState, req: reqwest::RequestBuilder) -> R<Value> {
    if s.cfg.ik_private.is_empty() { return Err(err(StatusCode::SERVICE_UNAVAILABLE, "ImageKit is not configured yet. Add IMAGEKIT_PRIVATE_KEY to backend/.env.")); }
    let res = req.basic_auth(&s.cfg.ik_private, Some("")).send().await.map_err(|e| err(StatusCode::BAD_GATEWAY, e))?;
    let status = res.status();
    let text = res.text().await.map_err(|e| err(StatusCode::BAD_GATEWAY, e))?;
    if !status.is_success() {
        let msg = serde_json::from_str::<Value>(&text).ok().and_then(|v| v["message"].as_str().map(String::from)).unwrap_or(text);
        return Err(err(StatusCode::BAD_GATEWAY, format!("ImageKit: {msg}")));
    }
    Ok(serde_json::from_str(&text).unwrap_or(json!({})))
}

async fn list_files(State(s): State<AppState>, jar: CookieJar, Query(q): Query<HashMap<String, String>>) -> R<Json<Value>> {
    let path = clean_path(q.get("path").map(String::as_str).unwrap_or("/"))?;
    let admin = is_admin(&s, &jar);
    if !admin && (path == "/uploads" || path.starts_with("/uploads/")) { return Err(err(StatusCode::FORBIDDEN, "Admin only")); }
    let get = |kind: &str| s.http.get(format!("{IK_API}/files")).query(&[("path", path.as_str()), ("type", kind), ("limit", "200"), ("sort", "DESC_CREATED")]);
    let files = ik_json(&s, get("file")).await?;
    let folders = ik_json(&s, get("folder")).await?;
    let mut files: Vec<Value> = files.as_array().cloned().unwrap_or_default().into_iter().map(|f| json!({
        "id": f["fileId"], "name": f["name"], "path": f["filePath"], "url": f["url"], "thumbnail": f["thumbnail"],
        "size": f["size"], "type": f["fileType"], "mime": f["mime"], "created": f["createdAt"] })).collect();
    let mut folders: Vec<Value> = folders.as_array().cloned().unwrap_or_default().into_iter().map(|f| json!({
        "id": f["folderId"], "name": f["name"], "path": f["folderPath"] })).collect();
    if !admin && path == "/" { // public view: only the curated folders; no ImageKit sample images/videos, wallpapers or staging uploads
        folders.retain(|f| matches!(f["name"].as_str().map(str::to_lowercase).as_deref(), Some("projects") | Some("achievements"))); files.clear();
    }
    Ok(Json(json!({ "path": path, "folders": folders, "files": files })))
}

#[derive(Deserialize)] struct MkDir { parent: String, name: String }
async fn mkdir(State(s): State<AppState>, jar: CookieJar, Json(b): Json<MkDir>) -> R<Json<Value>> {
    require_admin(&s, &jar)?;
    let (parent, name) = (clean_path(&b.parent)?, clean_name(&b.name)?);
    ik_json(&s, s.http.post(format!("{IK_API}/folder")).json(&json!({ "folderName": name, "parentFolderPath": parent }))).await?;
    Ok(Json(json!({ "ok": true })))
}
#[derive(Deserialize)] struct RmDir { path: String }
async fn rmdir(State(s): State<AppState>, jar: CookieJar, Json(b): Json<RmDir>) -> R<Json<Value>> {
    require_admin(&s, &jar)?;
    let p = clean_path(&b.path)?;
    if p == "/" { return Err(err(StatusCode::BAD_REQUEST, "cannot delete root")); }
    ik_json(&s, s.http.delete(format!("{IK_API}/folder")).json(&json!({ "folderPath": p }))).await?;
    Ok(Json(json!({ "ok": true })))
}
async fn rm_file(State(s): State<AppState>, jar: CookieJar, Path(id): Path<String>) -> R<Json<Value>> {
    require_admin(&s, &jar)?;
    if !id.chars().all(|c| c.is_ascii_alphanumeric()) { return Err(err(StatusCode::BAD_REQUEST, "invalid id")); }
    ik_json(&s, s.http.delete(format!("{IK_API}/files/{id}"))).await?;
    Ok(Json(json!({ "ok": true })))
}
async fn upload(State(s): State<AppState>, jar: CookieJar, Query(q): Query<HashMap<String, String>>, mut mp: Multipart) -> R<Json<Value>> {
    require_admin(&s, &jar)?;
    let folder = clean_path(q.get("folder").map(String::as_str).unwrap_or("/"))?;
    while let Some(field) = mp.next_field().await.map_err(|e| err(StatusCode::BAD_REQUEST, e))? {
        if field.name() != Some("file") { continue; }
        let name = clean_name(&field.file_name().unwrap_or("upload").replace(|c: char| !(c.is_ascii_alphanumeric() || " _-.".contains(c)), "_"))?;
        let mime = field.content_type().unwrap_or("application/octet-stream").to_string();
        if !(mime.starts_with("image/") || mime.starts_with("video/") || mime.starts_with("audio/") || mime == "application/pdf") { return Err(err(StatusCode::UNSUPPORTED_MEDIA_TYPE, "only images, videos, audio and PDFs are allowed")); }
        let bytes = field.bytes().await.map_err(|e| err(StatusCode::BAD_REQUEST, e))?;
        let part = reqwest::multipart::Part::bytes(bytes.to_vec()).file_name(name.clone()).mime_str(&mime).map_err(|e| err(StatusCode::BAD_REQUEST, e))?;
        let form = reqwest::multipart::Form::new().part("file", part).text("fileName", name).text("folder", folder.clone()).text("useUniqueFileName", "true");
        let v = ik_json(&s, s.http.post(IK_UPLOAD).multipart(form)).await?;
        return Ok(Json(json!({ "id": v["fileId"], "name": v["name"], "path": v["filePath"], "url": v["url"], "thumbnail": v["thumbnailUrl"], "size": v["size"] })));
    }
    Err(err(StatusCode::BAD_REQUEST, "no file field"))
}


#[derive(Deserialize)] struct MoveReq { from: String, to: String }
async fn move_file(State(s): State<AppState>, jar: CookieJar, Json(b): Json<MoveReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (from, to) = (clean_path(&b.from)?, clean_path(&b.to)?);
    ik_json(&s, s.http.post(format!("{IK_API}/files/move")).json(&json!({ "sourceFilePath": from, "destinationPath": to }))).await?; Ok(Json(json!({ "ok": true })))
}
async fn move_folder(State(s): State<AppState>, jar: CookieJar, Json(b): Json<MoveReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (from, to) = (clean_path(&b.from)?, clean_path(&b.to)?);
    if from == "/" || to == from || to.starts_with(&format!("{from}/")) { return Err(err(StatusCode::BAD_REQUEST, "cannot move a folder into itself")); }
    ik_json(&s, s.http.post(format!("{IK_API}/bulkJobs/moveFolder")).json(&json!({ "sourceFolderPath": from, "destinationPath": to }))).await?; Ok(Json(json!({ "ok": true })))
}
#[derive(Deserialize)] struct RenameReq { path: String, name: String }
async fn rename_file(State(s): State<AppState>, jar: CookieJar, Json(b): Json<RenameReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (p, n) = (clean_path(&b.path)?, clean_name(&b.name)?);
    ik_json(&s, s.http.put(format!("{IK_API}/files/rename")).json(&json!({ "filePath": p, "newFileName": n, "purgeCache": false }))).await?; Ok(Json(json!({ "ok": true })))
}
async fn rename_folder(State(s): State<AppState>, jar: CookieJar, Json(b): Json<RenameReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (p, n) = (clean_path(&b.path)?, clean_name(&b.name)?);
    ik_json(&s, s.http.post(format!("{IK_API}/bulkJobs/renameFolder")).json(&json!({ "folderPath": p, "newFolderName": n, "purgeCache": false }))).await?; Ok(Json(json!({ "ok": true })))
}

// ---------- content (portfolio_content), site defaults and per-visitor preferences (workspace_preferences) ----------
fn only_published(v: &mut Value) {
    match v {
        Value::Array(a) => { a.retain(|x| x.get("published").and_then(Value::as_bool) != Some(false)); a.iter_mut().for_each(only_published); }
        Value::Object(o) => o.values_mut().for_each(only_published),
        _ => {}
    }
}
async fn load_content(s: &AppState) -> R<Value> {
    sqlx::query_scalar::<_, Value>("SELECT data FROM portfolio_content WHERE id = 1").fetch_optional(&s.db).await.map_err(dberr)?
        .ok_or_else(|| err(StatusCode::NOT_FOUND, "No portfolio content in the database yet. Run `npm run content:seed` in the v2 project."))
}
async fn get_content(State(s): State<AppState>) -> R<Json<Value>> { let mut v = load_content(&s).await?; only_published(&mut v); Ok(Json(v)) }
async fn admin_get_content(State(s): State<AppState>, jar: CookieJar) -> R<Json<Value>> { require_admin(&s, &jar)?; Ok(Json(load_content(&s).await?)) }
async fn admin_put_content(State(s): State<AppState>, jar: CookieJar, Json(v): Json<Value>) -> R<Json<Value>> {
    require_admin(&s, &jar)?;
    if !v.is_object() || v.to_string().len() > 2_000_000 { return Err(err(StatusCode::BAD_REQUEST, "invalid content")); }
    sqlx::query("INSERT INTO portfolio_content (id, data, updated_at) VALUES (1, $1, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()").bind(PgJson(&v)).execute(&s.db).await.map_err(dberr)?;
    Ok(Json(v))
}
async fn pref_get(s: &AppState, key: &str) -> R<Option<Value>> { sqlx::query_scalar("SELECT data FROM workspace_preferences WHERE visitor_hash = $1").bind(key).fetch_optional(&s.db).await.map_err(dberr) }
async fn pref_put(s: &AppState, key: &str, v: &Value) -> R<()> {
    if !v.is_object() || v.to_string().len() > 32_000 { return Err(err(StatusCode::BAD_REQUEST, "invalid preferences")); }
    sqlx::query("INSERT INTO workspace_preferences (visitor_hash, data, updated_at) VALUES ($1, $2, now()) ON CONFLICT (visitor_hash) DO UPDATE SET data = EXCLUDED.data, updated_at = now()").bind(key).bind(PgJson(v)).execute(&s.db).await.map_err(dberr)?; Ok(())
}
fn visitor_key(s: &AppState, id: &str) -> String { sign(&s.cfg.auth_secret, &format!("visitor:{id}")) }
async fn get_settings(State(s): State<AppState>) -> R<Json<Value>> { Ok(Json(pref_get(&s, SITE_DEFAULT).await?.unwrap_or(json!({})))) }
async fn put_settings(State(s): State<AppState>, jar: CookieJar, Json(v): Json<Value>) -> R<Json<Value>> { require_admin(&s, &jar)?; pref_put(&s, SITE_DEFAULT, &v).await?; Ok(Json(json!({ "ok": true }))) }
async fn get_prefs(State(s): State<AppState>, jar: CookieJar) -> R<Json<Value>> {
    let Some(c) = jar.get(VISITOR) else { return Ok(Json(Value::Null)) };
    Ok(Json(pref_get(&s, &visitor_key(&s, c.value())).await?.unwrap_or(Value::Null)))
}
async fn put_prefs(State(s): State<AppState>, jar: CookieJar, Json(v): Json<Value>) -> R<(CookieJar, Json<Value>)> {
    let (id, jar) = match jar.get(VISITOR) {
        Some(c) => (c.value().to_string(), jar),
        None => { let id = rand_id(); let c = Cookie::build((VISITOR, id.clone())).http_only(true).same_site(SameSite::Lax).path("/").secure(s.cfg.secure).max_age(time::Duration::days(365)).build(); (id, jar.add(c)) }
    };
    pref_put(&s, &visitor_key(&s, &id), &v).await?;
    Ok((jar, Json(json!({ "ok": true }))))
}
async fn config_public(State(s): State<AppState>) -> Json<Value> { Json(json!({ "imagekitEndpoint": s.cfg.ik_endpoint })) }

// ======================= copy (cut/copy/paste) =======================
async fn copy_file(State(s): State<AppState>, jar: CookieJar, Json(b): Json<MoveReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (from, to) = (clean_path(&b.from)?, clean_path(&b.to)?);
    ik_json(&s, s.http.post(format!("{IK_API}/files/copy")).json(&json!({ "sourceFilePath": from, "destinationPath": to, "includeFileVersions": false }))).await?; Ok(Json(json!({ "ok": true })))
}
async fn copy_folder(State(s): State<AppState>, jar: CookieJar, Json(b): Json<MoveReq>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let (from, to) = (clean_path(&b.from)?, clean_path(&b.to)?);
    if from == "/" || to == from || to.starts_with(&format!("{from}/")) { return Err(err(StatusCode::BAD_REQUEST, "cannot copy a folder into itself")); }
    ik_json(&s, s.http.post(format!("{IK_API}/bulkJobs/copyFolder")).json(&json!({ "sourceFolderPath": from, "destinationPath": to, "includeVersions": false }))).await?; Ok(Json(json!({ "ok": true })))
}

// ======================= helpers: client ip, rate limit =======================
fn client_ip(h: &HeaderMap, addr: &SocketAddr) -> String {
    h.get("x-forwarded-for").and_then(|v| v.to_str().ok()).and_then(|v| v.split(',').next()).map(|v| v.trim().to_string()).filter(|v| !v.is_empty()).unwrap_or_else(|| addr.ip().to_string())
}
async fn allow(s: &AppState, key: String, limit: u32, secs: u64) -> bool {
    let mut m = s.rl.lock().await; if m.len() > 5000 { m.retain(|_, v| v.1.elapsed() < Duration::from_secs(secs)); }
    let e = m.entry(key).or_insert((0, Instant::now())); if e.1.elapsed() > Duration::from_secs(secs) { *e = (0, Instant::now()); } e.0 += 1; e.0 <= limit
}

// ======================= analytics (own tables; created if missing) =======================
async fn init_tables(db: &PgPool) {
    for q in ["CREATE TABLE IF NOT EXISTS vos_visitors (id text PRIMARY KEY, device_key text NOT NULL, first_seen timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now())",
        "CREATE INDEX IF NOT EXISTS vos_visitors_device_idx ON vos_visitors (device_key)",
        "CREATE TABLE IF NOT EXISTS vos_sessions (id text PRIMARY KEY, visitor_id text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(), source text NOT NULL, medium text NOT NULL DEFAULT '', campaign text NOT NULL DEFAULT '', link_code text, referrer_host text NOT NULL DEFAULT '', entry_path text NOT NULL DEFAULT '/', device text NOT NULL DEFAULT '', browser text NOT NULL DEFAULT '', os text NOT NULL DEFAULT '', in_app text NOT NULL DEFAULT '', country text NOT NULL DEFAULT '', is_returning boolean NOT NULL DEFAULT false)",
        "CREATE INDEX IF NOT EXISTS vos_sessions_started_idx ON vos_sessions (started_at)", "CREATE INDEX IF NOT EXISTS vos_sessions_visitor_idx ON vos_sessions (visitor_id)",
        "CREATE TABLE IF NOT EXISTS vos_events (id bigserial PRIMARY KEY, session_id text NOT NULL, visitor_id text NOT NULL, kind text NOT NULL, name text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now())",
        "CREATE INDEX IF NOT EXISTS vos_events_created_idx ON vos_events (created_at)", "CREATE INDEX IF NOT EXISTS vos_events_kind_idx ON vos_events (kind, name)",
        "CREATE TABLE IF NOT EXISTS vos_links (code text PRIMARY KEY, label text NOT NULL, source text NOT NULL, medium text NOT NULL DEFAULT 'social', campaign text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now())"] {
        if let Err(e) = sqlx::query(q).execute(db).await { tracing::error!("analytics table setup: {e}"); }
    }
}
fn host_of(u: &str) -> String { url::Url::parse(u).ok().and_then(|x| x.host_str().map(|h| h.trim_start_matches("www.").to_lowercase())).unwrap_or_default() }
fn ua_info(ua: &str) -> (String, String, String, String) {
    let l = ua.to_lowercase();
    let device = if l.contains("ipad") || l.contains("tablet") { "tablet" } else if l.contains("mobi") || l.contains("iphone") || l.contains("android") { "mobile" } else { "desktop" };
    let browser = if l.contains("edg/") || l.contains("edga/") || l.contains("edgios/") { "Edge" } else if l.contains("opr/") || l.contains("opera") { "Opera" } else if l.contains("firefox") || l.contains("fxios") { "Firefox" } else if l.contains("samsungbrowser") { "Samsung Internet" } else if l.contains("chrome") || l.contains("crios") { "Chrome" } else if l.contains("safari") { "Safari" } else { "Other" };
    let os = if l.contains("iphone") || l.contains("ipad") || l.contains("ipod") { "iOS" } else if l.contains("android") { "Android" } else if l.contains("windows") { "Windows" } else if l.contains("mac os") || l.contains("macintosh") { "macOS" } else if l.contains("linux") || l.contains("cros") { "Linux" } else { "Other" };
    let in_app = [("instagram", "instagram"), ("linkedinapp", "linkedin"), ("fban", "facebook"), ("fbav", "facebook"), ("fb_iab", "facebook"), ("snapchat", "snapchat"), ("tiktok", "tiktok"), ("musical_ly", "tiktok"), ("bytedancewebview", "tiktok"), ("twitter", "x"), ("whatsapp", "whatsapp"), ("telegram", "telegram")].iter().find(|(k, _)| l.contains(k)).map(|(_, v)| *v).unwrap_or("");
    (device.into(), browser.into(), os.into(), in_app.into())
}
fn source_from_referrer(host: &str) -> Option<(&'static str, &'static str)> {
    let h = host;
    if h.is_empty() { return None; }
    let has = |k: &str| h == k || h.ends_with(&format!(".{k}"));
    if h.starts_with("google.") || h.contains(".google.") || has("googleusercontent.com") { Some(("google", "organic")) }
    else if has("bing.com") { Some(("bing", "organic")) } else if has("duckduckgo.com") { Some(("duckduckgo", "organic")) } else if has("yahoo.com") || has("ecosia.org") || has("brave.com") || has("yandex.com") { Some(("other-search", "organic")) }
    else if has("linkedin.com") || has("lnkd.in") { Some(("linkedin", "social")) } else if has("instagram.com") { Some(("instagram", "social")) } else if has("whatsapp.com") || has("wa.me") { Some(("whatsapp", "social")) }
    else if has("facebook.com") || has("fb.com") || has("fb.me") { Some(("facebook", "social")) } else if has("t.co") || has("x.com") || has("twitter.com") { Some(("x", "social")) }
    else if has("github.com") { Some(("github", "referral")) } else if has("youtube.com") || has("youtu.be") { Some(("youtube", "social")) } else if has("reddit.com") { Some(("reddit", "social")) } else if has("telegram.org") || has("t.me") { Some(("telegram", "social")) } else { None }
}
fn safe_name(v: &str, max: usize) -> String { v.chars().filter(|c| c.is_ascii_alphanumeric() || "-_. ".contains(*c)).take(max).collect() }
fn safe_token(v: &str, max: usize) -> String { v.chars().filter(|c| c.is_ascii_alphanumeric() || "-_. ".contains(*c)).take(max).collect::<String>().to_lowercase() }
#[derive(Deserialize)] struct Track { kind: String, session: String, name: Option<String>, path: Option<String>, referrer: Option<String>, utm_source: Option<String>, utm_medium: Option<String>, utm_campaign: Option<String>, c: Option<String>, fp: Option<String> }
async fn analytics_config(s: &AppState) -> Value { pref_get(s, "__analytics__").await.ok().flatten().unwrap_or(json!({ "domain": "", "enabled": true })) }
async fn consent(State(s): State<AppState>, jar: CookieJar, Json(b): Json<Value>) -> (CookieJar, Json<Value>) {
    if b["accept"].as_bool() != Some(true) { return (jar.remove(Cookie::build("vsh_vid").path("/").build()), Json(json!({ "ok": true }))); }
    let jar = if jar.get("vsh_vid").is_some() { jar } else { jar.add(Cookie::build(("vsh_vid", rand_id())).http_only(true).same_site(SameSite::Lax).path("/").secure(s.cfg.secure).max_age(time::Duration::days(365)).build()) };
    (jar, Json(json!({ "ok": true })))
}
async fn track(State(s): State<AppState>, ConnectInfo(addr): ConnectInfo<SocketAddr>, headers: HeaderMap, jar: CookieJar, Json(b): Json<Track>) -> (CookieJar, StatusCode) {
    let none = |j: CookieJar| (j, StatusCode::NO_CONTENT);
    let Some(vid_cookie) = jar.get("vsh_vid").map(|c| c.value().to_string()) else { return none(jar) }; // no consent cookie = nothing is recorded
    if is_admin(&s, &jar) || !allow(&s, format!("trk:{}", client_ip(&headers, &addr)), 240, 60).await { return none(jar); }
    let ua = headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()).unwrap_or("").to_string(); let ual = ua.to_lowercase();
    if ua.is_empty() || ["bot", "crawl", "spider", "headless", "preview", "slurp", "facebookexternalhit"].iter().any(|k| ual.contains(k)) { return none(jar); }
    if analytics_config(&s).await["enabled"].as_bool() == Some(false) { return none(jar); }
    let session = safe_token(&b.session, 64); if session.len() < 8 { return none(jar); }
    let ip = client_ip(&headers, &addr);
    let device_key = { let mut m = HmacSha::new_from_slice(s.cfg.auth_secret.as_bytes()).unwrap(); m.update(format!("dev|{ip}|{ua}|{}", b.fp.clone().unwrap_or_default()).as_bytes()); B64.encode(m.finalize().into_bytes()) };
    // Visitor identity: the consent cookie wins; if it was cleared, the same IP + same device (UA + screen/tz/lang/cores…) maps back to the same visitor. Same IP but a different device is a new visitor.
    let known: Option<String> = sqlx::query_scalar("SELECT id FROM vos_visitors WHERE id = $1").bind(&vid_cookie).fetch_optional(&s.db).await.ok().flatten();
    let (vid, jar) = match known { Some(id) => (id, jar), None => {
        let same: Option<String> = sqlx::query_scalar("SELECT id FROM vos_visitors WHERE device_key = $1 ORDER BY first_seen LIMIT 1").bind(&device_key).fetch_optional(&s.db).await.ok().flatten();
        match same { Some(id) => { let j = jar.add(Cookie::build(("vsh_vid", id.clone())).http_only(true).same_site(SameSite::Lax).path("/").secure(s.cfg.secure).max_age(time::Duration::days(365)).build()); (id, j) }
            None => { let _ = sqlx::query("INSERT INTO vos_visitors (id, device_key) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING").bind(&vid_cookie).bind(&device_key).execute(&s.db).await; (vid_cookie, jar) } } } };
    let _ = sqlx::query("UPDATE vos_visitors SET last_seen = now() WHERE id = $1").bind(&vid).execute(&s.db).await;
    match b.kind.as_str() {
        "visit" => {
            let (device, browser, os, in_app) = ua_info(&ua); let ref_host = host_of(b.referrer.as_deref().unwrap_or(""));
            let own = analytics_config(&s).await["domain"].as_str().map(|d| d.trim_start_matches("https://").trim_start_matches("http://").trim_start_matches("www.").trim_end_matches('/').to_lowercase()).unwrap_or_default();
            let ref_host = if !own.is_empty() && ref_host == own { String::new() } else { ref_host };
            let code = b.c.as_deref().map(|c| safe_token(c, 16)).filter(|c| !c.is_empty());
            let link: Option<(String, String, String)> = match &code { Some(c) => sqlx::query_as("SELECT source, medium, campaign FROM vos_links WHERE code = $1").bind(c).fetch_optional(&s.db).await.ok().flatten(), None => None };
            let (source, medium, campaign) = if let Some(l) = link { l } else if let Some(u) = b.utm_source.as_deref().filter(|u| !u.is_empty()) { (safe_token(u, 40), safe_token(b.utm_medium.as_deref().unwrap_or("campaign"), 40), safe_token(b.utm_campaign.as_deref().unwrap_or(""), 60)) }
                else if let Some((src, med)) = source_from_referrer(&ref_host) { (src.to_string(), med.to_string(), String::new()) }
                else if !in_app.is_empty() { (in_app.clone(), "in-app".into(), String::new()) } else if ref_host.is_empty() { ("direct".into(), "none".into(), String::new()) } else { (ref_host.clone(), "referral".into(), String::new()) };
            let country = ["cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country"].iter().find_map(|h| headers.get(*h).and_then(|v| v.to_str().ok())).unwrap_or("").to_uppercase();
            let returning: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM vos_sessions WHERE visitor_id = $1)").bind(&vid).fetch_one(&s.db).await.unwrap_or(false);
            let _ = sqlx::query("INSERT INTO vos_sessions (id, visitor_id, source, medium, campaign, link_code, referrer_host, entry_path, device, browser, os, in_app, country, is_returning) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING")
                .bind(&session).bind(&vid).bind(&source).bind(&medium).bind(&campaign).bind(&code).bind(&ref_host).bind(safe_token(b.path.as_deref().unwrap_or("/"), 80)).bind(&device).bind(&browser).bind(&os).bind(&in_app).bind(country.chars().take(2).collect::<String>()).bind(returning).execute(&s.db).await;
            let _ = sqlx::query("INSERT INTO vos_events (session_id, visitor_id, kind, name) VALUES ($1,$2,'visit',$3)").bind(&session).bind(&vid).bind(safe_token(b.path.as_deref().unwrap_or("/"), 80)).execute(&s.db).await;
        }
        "event" => { let kind = safe_token(b.name.as_deref().unwrap_or("").split(':').next().unwrap_or(""), 20); let name = safe_name(b.name.as_deref().unwrap_or("").split_once(':').map(|x| x.1).unwrap_or(""), 80);
            if ["app_open", "project_view", "outbound", "game", "search"].contains(&kind.as_str()) { let _ = sqlx::query("INSERT INTO vos_events (session_id, visitor_id, kind, name) VALUES ($1,$2,$3,$4)").bind(&session).bind(&vid).bind(kind).bind(name).execute(&s.db).await; }
            let _ = sqlx::query("UPDATE vos_sessions SET last_seen = now() WHERE id = $1").bind(&session).execute(&s.db).await; }
        _ => { let _ = sqlx::query("UPDATE vos_sessions SET last_seen = now() WHERE id = $1").bind(&session).execute(&s.db).await; }
    }
    (jar, StatusCode::NO_CONTENT)
}
async fn jq(s: &AppState, sql: &str, days: i32) -> Value { sqlx::query_scalar::<_, Value>(sql).bind(days).fetch_one(&s.db).await.unwrap_or(Value::Null) }
async fn admin_analytics(State(s): State<AppState>, jar: CookieJar, Query(q): Query<HashMap<String, String>>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let days: i32 = q.get("days").and_then(|d| d.parse().ok()).unwrap_or(30).clamp(1, 365);
    let w = "started_at >= now() - make_interval(days => $1)";
    let agg = |inner: &str| format!("SELECT coalesce(json_agg(t), '[]'::json) FROM ({inner}) t");
    let g = |col: &str| agg(&format!("SELECT {col} AS name, count(*)::int AS sessions, count(DISTINCT visitor_id)::int AS visitors FROM vos_sessions WHERE {w} AND {col} <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 12"));
    let ev = |kind: &str| agg(&format!("SELECT name, count(*)::int AS count, count(DISTINCT visitor_id)::int AS visitors FROM vos_events WHERE kind = '{kind}' AND created_at >= now() - make_interval(days => $1) GROUP BY 1 ORDER BY 2 DESC LIMIT 15"));
    let totals = jq(&s, &format!("SELECT json_build_object('visitors', count(DISTINCT visitor_id), 'sessions', count(*), 'returning', count(*) FILTER (WHERE is_returning), 'avg_seconds', coalesce(round(avg(extract(epoch FROM (last_seen - started_at)))), 0), 'active_now', count(*) FILTER (WHERE last_seen > now() - interval '5 minutes')) FROM vos_sessions WHERE {w}"), days).await;
    let sources = jq(&s, &agg(&format!("SELECT source, medium, count(*)::int AS sessions, count(DISTINCT visitor_id)::int AS visitors FROM vos_sessions WHERE {w} GROUP BY 1,2 ORDER BY 3 DESC LIMIT 25")), days).await;
    let daily = jq(&s, &agg("SELECT to_char(d, 'YYYY-MM-DD') AS day, coalesce(x.sessions, 0)::int AS sessions, coalesce(x.visitors, 0)::int AS visitors FROM generate_series(current_date - ($1 - 1), current_date, interval '1 day') d LEFT JOIN (SELECT started_at::date AS day, count(*) AS sessions, count(DISTINCT visitor_id) AS visitors FROM vos_sessions GROUP BY 1) x ON x.day = d::date ORDER BY d"), days).await;
    let recent = jq(&s, &agg(&format!("SELECT started_at, source, medium, campaign, device, browser, os, in_app, country, entry_path, referrer_host, is_returning AS returning, round(extract(epoch FROM (last_seen - started_at)))::int AS seconds FROM vos_sessions WHERE {w} ORDER BY started_at DESC LIMIT 30")), days).await;
    let links = jq(&s, &agg(&format!("SELECT l.code, l.label, l.source, l.medium, l.campaign, count(s.id)::int AS sessions, count(DISTINCT s.visitor_id)::int AS visitors FROM vos_links l LEFT JOIN vos_sessions s ON s.link_code = l.code AND s.{w} GROUP BY l.code ORDER BY l.created_at DESC")), days).await;
    Ok(Json(json!({ "days": days, "config": analytics_config(&s).await, "totals": totals, "sources": sources, "daily": daily, "recent": recent, "links": links,
        "devices": jq(&s, &g("device"), days).await, "browsers": jq(&s, &g("browser"), days).await, "os": jq(&s, &g("os"), days).await, "in_app": jq(&s, &g("in_app"), days).await, "countries": jq(&s, &g("country"), days).await, "referrers": jq(&s, &g("referrer_host"), days).await,
        "apps": jq(&s, &ev("app_open"), days).await, "projects": jq(&s, &ev("project_view"), days).await, "outbound": jq(&s, &ev("outbound"), days).await, "games": jq(&s, &ev("game"), days).await })))
}
async fn admin_analytics_config(State(s): State<AppState>, jar: CookieJar, Json(v): Json<Value>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let domain = v["domain"].as_str().unwrap_or("").trim().to_lowercase(); if !domain.chars().all(|c| c.is_ascii_alphanumeric() || ".-:/".contains(c)) || domain.len() > 120 { return Err(err(StatusCode::BAD_REQUEST, "invalid domain")); }
    pref_put(&s, "__analytics__", &json!({ "domain": domain, "enabled": v["enabled"].as_bool().unwrap_or(true) })).await?; Ok(Json(json!({ "ok": true })))
}
#[derive(Deserialize)] struct NewLink { label: String, source: String, medium: Option<String>, campaign: Option<String> }
async fn admin_new_link(State(s): State<AppState>, jar: CookieJar, Json(b): Json<NewLink>) -> R<Json<Value>> {
    require_admin(&s, &jar)?; let label = b.label.trim().chars().take(60).collect::<String>(); if label.is_empty() { return Err(err(StatusCode::BAD_REQUEST, "label required")); }
    let code: String = rand_id().chars().filter(|c| c.is_ascii_alphanumeric()).take(7).collect::<String>().to_lowercase();
    sqlx::query("INSERT INTO vos_links (code, label, source, medium, campaign) VALUES ($1,$2,$3,$4,$5)").bind(&code).bind(&label).bind(safe_token(&b.source, 30)).bind(safe_token(b.medium.as_deref().unwrap_or("social"), 30)).bind(safe_token(b.campaign.as_deref().unwrap_or(""), 60)).execute(&s.db).await.map_err(dberr)?;
    Ok(Json(json!({ "code": code })))
}
async fn admin_del_link(State(s): State<AppState>, jar: CookieJar, Path(code): Path<String>) -> R<Json<Value>> { require_admin(&s, &jar)?; sqlx::query("DELETE FROM vos_links WHERE code = $1").bind(safe_token(&code, 16)).execute(&s.db).await.map_err(dberr)?; Ok(Json(json!({ "ok": true }))) }

// ======================= web browser proxy (SSRF-guarded, sandboxed) =======================
fn ip_ok(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(v) => { let o = v.octets(); !(v.is_loopback() || v.is_private() || v.is_link_local() || v.is_unspecified() || v.is_broadcast() || v.is_multicast() || v.is_documentation() || (o[0] == 100 && (64..128).contains(&o[1])) || o[0] == 0 || o[0] >= 240) }
        IpAddr::V6(v) => { if let Some(m) = v.to_ipv4_mapped() { return ip_ok(&IpAddr::V4(m)); } let s = v.segments(); !(v.is_loopback() || v.is_unspecified() || v.is_multicast() || (s[0] & 0xfe00) == 0xfc00 || (s[0] & 0xffc0) == 0xfe80) }
    }
}
fn prox(abs: &str) -> String { format!("/api/browse?url={}", url::form_urlencoded::byte_serialize(abs.as_bytes()).collect::<String>()) }
pub fn rewrite_html(html: &str, base: &url::Url) -> String {
    let skip = |v: &str| { let l = v.trim().to_lowercase(); l.is_empty() || l.starts_with('#') || ["javascript:", "data:", "mailto:", "tel:", "blob:", "about:"].iter().any(|p| l.starts_with(p)) };
    let abs = |v: &str| base.join(v.trim()).ok().filter(|u| u.scheme() == "http" || u.scheme() == "https");
    let form_re = Regex::new(r#"(?is)<form\b([^>]*)>"#).unwrap(); let act_re = Regex::new(r#"(?is)\s(?:action|method)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)"#).unwrap(); let act_val = Regex::new(r#"(?is)\saction\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))"#).unwrap();
    let out = form_re.replace_all(html, |c: &regex::Captures| { let attrs = &c[1]; let target = act_val.captures(attrs).map(|m| m.get(2).or(m.get(3)).or(m.get(4)).map(|x| x.as_str().to_string()).unwrap_or_default()).unwrap_or_default();
        let a = if target.trim().is_empty() { Some(base.clone()) } else { abs(&target) }; let clean = act_re.replace_all(attrs, "");
        match a { Some(u) => format!("<form{clean} action=\"/api/browse\" method=\"get\"><input type=\"hidden\" name=\"__vos_url\" value=\"{}\">", u.as_str().replace('&', "&amp;").replace('"', "&quot;")), None => format!("<form{clean}>") } }).into_owned();
    let attr_re = Regex::new(r#"(?i)\b(href|src|poster|data-src)\s*=\s*("([^"]*)"|'([^']*)')"#).unwrap();
    let out = attr_re.replace_all(&out, |c: &regex::Captures| { let v = c.get(3).or(c.get(4)).map(|m| m.as_str()).unwrap_or(""); let v = v.replace("&amp;", "&");
        if skip(&v) { return c[0].to_string(); } match abs(&v) { Some(u) => format!("{}=\"{}\"", &c[1], prox(u.as_str())), None => c[0].to_string() } }).into_owned();
    let out = Regex::new(r#"(?is)\s(?:srcset|integrity|nonce)\s*=\s*("[^"]*"|'[^']*')"#).unwrap().replace_all(&out, "").into_owned();
    let out = Regex::new(r#"(?is)<base\b[^>]*>"#).unwrap().replace_all(&out, "").into_owned();
    let out = Regex::new(r#"(?is)<meta[^>]+http-equiv\s*=\s*["']?(?:content-security-policy|refresh)[^>]*>"#).unwrap().replace_all(&out, "").into_owned();
    let hook = format!("<script>(function(){{var u={};function s(){{parent.postMessage({{vos:1,url:u,title:document.title}},'*')}}s();addEventListener('load',s)}})()</script>", serde_json::to_string(base.as_str()).unwrap());
    match out.to_lowercase().find("<head") { Some(i) => match out[i..].find('>') { Some(j) => format!("{}{}{}", &out[..i + j + 1], hook, &out[i + j + 1..]), None => format!("{hook}{out}") }, None => format!("{hook}{out}") }
}
pub fn rewrite_css(css: &str, base: &url::Url) -> String {
    Regex::new(r#"url\(\s*(['"]?)([^)'"]+)(['"]?)\s*\)"#).unwrap().replace_all(css, |c: &regex::Captures| { let v = &c[2]; if v.starts_with("data:") || v.starts_with('#') { return c[0].to_string(); } match base.join(v.trim()).ok().filter(|u| u.scheme().starts_with("http")) { Some(u) => format!("url({}{}{})", &c[1], prox(u.as_str()), &c[3]), None => c[0].to_string() } }).into_owned()
}
async fn browse(st: State<AppState>, ci: ConnectInfo<SocketAddr>, headers: HeaderMap, q: Query<Vec<(String, String)>>) -> Response {
    match browse_inner(st, ci, headers, q).await { Ok(r) => r, Err(ApiErr(code, msg)) => { let esc = msg.replace('&', "&amp;").replace('<', "&lt;"); (code, [(header::CONTENT_TYPE, "text/html; charset=utf-8".to_string()), (header::CONTENT_SECURITY_POLICY, "sandbox".to_string())], format!("<body style=\"font:16px system-ui;background:#10141c;color:#e8edf5;display:grid;place-items:center;height:90vh;text-align:center\"><div><h2>Can’t open this page</h2><p style=\"color:#8a95a8\">{esc}</p></div></body>")).into_response() } }
}
async fn browse_inner(State(s): State<AppState>, ConnectInfo(addr): ConnectInfo<SocketAddr>, headers: HeaderMap, Query(q): Query<Vec<(String, String)>>) -> Result<Response, ApiErr> {
    if std::env::var("BROWSER_PROXY").ok().as_deref() == Some("false") { return Err(err(StatusCode::NOT_FOUND, "Browser proxy is disabled")); }
    if !allow(&s, format!("br:{}", client_ip(&headers, &addr)), 300, 60).await { return Err(err(StatusCode::TOO_MANY_REQUESTS, "Too many requests, slow down.")); }
    let raw = q.iter().find(|(k, _)| k == "url" || k == "__vos_url").map(|(_, v)| v.clone()).ok_or_else(|| err(StatusCode::BAD_REQUEST, "missing url"))?;
    let mut target = url::Url::parse(&raw).map_err(|_| err(StatusCode::BAD_REQUEST, "invalid url"))?;
    if q.iter().any(|(k, _)| k == "__vos_url") { let extra: Vec<(&String, &String)> = q.iter().filter(|(k, _)| k != "__vos_url" && k != "url").map(|(k, v)| (k, v)).collect(); if !extra.is_empty() { target.query_pairs_mut().extend_pairs(extra); } }
    let mut res = None;
    for _ in 0..6 {
        if !(target.scheme() == "http" || target.scheme() == "https") { return Err(err(StatusCode::BAD_REQUEST, "only http(s) pages can be opened")); }
        let host = target.host_str().ok_or_else(|| err(StatusCode::BAD_REQUEST, "invalid host"))?.to_string(); let port = target.port_or_known_default().unwrap_or(443);
        if ![80, 443, 8080, 8443].contains(&port) { return Err(err(StatusCode::FORBIDDEN, "port not allowed")); }
        let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host.as_str(), port)).await.map_err(|_| err(StatusCode::BAD_GATEWAY, "could not resolve host"))?.collect();
        if addrs.is_empty() || addrs.iter().any(|a| !ip_ok(&a.ip())) { return Err(err(StatusCode::FORBIDDEN, "this address is not allowed")); }
        let client = reqwest::Client::builder().resolve(&host, addrs[0]).redirect(reqwest::redirect::Policy::none()).timeout(Duration::from_secs(12)).user_agent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 VishwasOS").build().map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e))?;
        let r = client.get(target.clone()).header("Accept", "text/html,application/xhtml+xml,*/*;q=0.8").header("Accept-Language", "en").send().await.map_err(|_| err(StatusCode::BAD_GATEWAY, "the site did not respond"))?;
        if r.status().is_redirection() { if let Some(l) = r.headers().get("location").and_then(|v| v.to_str().ok()) { target = target.join(l).map_err(|_| err(StatusCode::BAD_GATEWAY, "bad redirect"))?; continue; } }
        res = Some(r); break;
    }
    let mut r = res.ok_or_else(|| err(StatusCode::BAD_GATEWAY, "too many redirects"))?; let status = r.status();
    let ct = r.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("application/octet-stream").to_string(); let mut body: Vec<u8> = Vec::new();
    while let Some(c) = r.chunk().await.map_err(|_| err(StatusCode::BAD_GATEWAY, "download failed"))? { body.extend_from_slice(&c); if body.len() > 12 * 1024 * 1024 { return Err(err(StatusCode::PAYLOAD_TOO_LARGE, "page too large")); } }
    let lct = ct.to_lowercase();
    let out: Vec<u8> = if lct.contains("text/html") { rewrite_html(&String::from_utf8_lossy(&body), &target).into_bytes() } else if lct.contains("text/css") { rewrite_css(&String::from_utf8_lossy(&body), &target).into_bytes() } else { body };
    let ct_out = if lct.contains("text/html") { "text/html; charset=utf-8".to_string() } else { ct };
    Ok((StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::OK), [(header::CONTENT_TYPE, ct_out), (header::CONTENT_SECURITY_POLICY, "sandbox allow-scripts allow-forms allow-popups allow-modals".into()), (header::REFERRER_POLICY, "no-referrer".into()), (header::X_CONTENT_TYPE_OPTIONS, "nosniff".into()), (header::CACHE_CONTROL, "private, max-age=300".into())], out).into_response())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn blocks_private_ips() { for a in ["127.0.0.1", "10.0.0.5", "192.168.1.1", "169.254.169.254", "172.16.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"] { assert!(!ip_ok(&a.parse().unwrap()), "{a}"); } for a in ["8.8.8.8", "1.1.1.1", "2606:4700::1111"] { assert!(ip_ok(&a.parse().unwrap()), "{a}"); } }
    #[test] fn rewrites_html() {
        let base = url::Url::parse("https://example.com/a/b").unwrap();
        let h = rewrite_html(r##"<head><base href="/x"></head><a href="/c?x=1&amp;y=2">l</a><img src='img.png' srcset="a 1x"><a href="#top">t</a><a href="javascript:alert(1)">j</a><form action="/search" method="post"><input name=q></form>"##, &base);
        assert!(h.contains("/api/browse?url=https%3A%2F%2Fexample.com%2Fc%3Fx%3D1%26y%3D2")); assert!(h.contains("img.png".replace("img.png", "%2Fa%2Fimg.png").as_str())); assert!(!h.contains("srcset")); assert!(!h.contains("<base")); assert!(h.contains("href=\"#top\"")); assert!(h.contains("javascript:alert(1)"));
        assert!(h.contains(r#"action="/api/browse" method="get"><input type="hidden" name="__vos_url" value="https://example.com/search">"#)); assert!(h.contains("postMessage"));
    }
}

fn env(k: &str) -> Option<String> { std::env::var(k).ok().filter(|v| !v.is_empty()) }

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt().with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into())).init();
    let auth_secret = env("AUTH_SECRET").expect("AUTH_SECRET is missing in backend/.env. Copy it from the v2 project's .env (32+ characters).");
    assert!(auth_secret.len() >= 32, "AUTH_SECRET must contain at least 32 characters");
    let cfg = Config { ik_private: env("IMAGEKIT_PRIVATE_KEY").unwrap_or_default(), ik_endpoint: env("IMAGEKIT_URL_ENDPOINT").unwrap_or_default(), auth_secret, secure: env("COOKIE_SECURE").as_deref() == Some("true") };
    // statement cache off so it also works through Neon's pooled (PgBouncer) endpoint
    let opts = PgConnectOptions::from_str(&env("DATABASE_URL").expect("DATABASE_URL is missing in backend/.env. Copy it from the v2 project's .env.")).expect("invalid DATABASE_URL").statement_cache_capacity(0);
    let db = PgPoolOptions::new().max_connections(5).acquire_timeout(Duration::from_secs(10)).connect_with(opts).await.expect("could not connect to the database");
    let state = AppState { cfg: Arc::new(cfg), http: reqwest::Client::new(), db, fails: Arc::new(Mutex::new((0, Instant::now()))), rl: Arc::new(Mutex::new(HashMap::new())) };
    init_tables(&state.db).await;

    let api = Router::new()
        .route("/auth/login", post(login)).route("/auth/logout", post(logout)).route("/auth/me", get(me))
        .route("/files", get(list_files)).route("/files/upload", post(upload).layer(DefaultBodyLimit::max(250 * 1024 * 1024)))
        .route("/files/copy", post(copy_file)).route("/folders/copy", post(copy_folder)).route("/track", post(track)).route("/track/consent", post(consent)).route("/browse", get(browse)).route("/admin/analytics", get(admin_analytics)).route("/admin/analytics/config", post(admin_analytics_config)).route("/admin/links", post(admin_new_link)).route("/admin/links/:code", delete(admin_del_link)).route("/files/move", post(move_file)).route("/files/rename", post(rename_file)).route("/folders/move", post(move_folder)).route("/folders/rename", post(rename_folder)).route("/files/:id", delete(rm_file)).route("/folders", post(mkdir).delete(rmdir))
        .route("/settings", get(get_settings).put(put_settings)).route("/preferences", get(get_prefs).put(put_prefs))
        .route("/content", get(get_content)).route("/admin/content", get(admin_get_content).put(admin_put_content))
        .route("/config", get(config_public))
        .fallback(|| async { ApiErr(StatusCode::NOT_FOUND, "not found".into()) });
    let mut app = Router::new().nest("/api", api);
    if let Some(dist) = env("FRONTEND_DIST") {
        app = app.fallback_service(ServeDir::new(&dist).fallback(ServeFile::new(format!("{dist}/index.html"))));
    }
    let app = app.layer(TraceLayer::new_for_http()).with_state(state);
    let port = env("PORT").unwrap_or_else(|| "8787".into());
    let l = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}")).await.unwrap();
    tracing::info!("listening on :{port}");
    axum::serve(l, app.into_make_service_with_connect_info::<SocketAddr>()).await.unwrap();
}

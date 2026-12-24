import { lazy, Suspense } from 'react';
const Room = lazy(() => import('../room/Room'));
export default function RoomApp() { return <Suspense fallback={<div className="loading">Loading room…</div>}><Room /></Suspense>; }

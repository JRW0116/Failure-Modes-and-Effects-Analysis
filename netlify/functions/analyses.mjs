import {getUser,verifyRequestOrigin} from '@netlify/identity';import {getDatabase} from '@netlify/database';
const projectKeys=['fmeaType','productProcess','owner','revision','preparedBy','reviewDate'];
const rowKeys=['item','function','failureMode','effect','cause','prevention','detection','severity','occurrence','detectionRank','action','actionOwner','dueDate','status'];
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
export function validateAnalysis(d){return plain(d)&&Object.keys(d).every(k=>['project','rows'].includes(k))&&plain(d.project)&&Object.keys(d.project).every(k=>projectKeys.includes(k)&&typeof d.project[k]==='string'&&d.project[k].length<=20000)&&Array.isArray(d.rows)&&d.rows.length<=1000&&d.rows.every(r=>plain(r)&&Object.keys(r).every(k=>rowKeys.includes(k)&&(typeof r[k]==='string'&&r[k].length<=20000||typeof r[k]==='number'&&Number.isFinite(r[k]))));}
export const createHandler = ({getUser, getDatabase, verifyRequestOrigin}) => async request => {
 const user = await getUser();
 if (request.method === 'GET') {
  if (!user) return new Response('Please sign in', {status:401});
  const db = getDatabase();
  const admin = !!user.roles?.includes('admin');
  const rows = admin ? await db.sql`SELECT id,owner_email,data,created_at FROM analyses ORDER BY id DESC` : await db.sql`SELECT id,owner_email,data,created_at FROM analyses WHERE owner_id=${user.id} ORDER BY id DESC`;
  return Response.json({records:rows,admin}, {headers:{'Cache-Control':'no-store'}});
 }
 if (request.method !== 'POST') return new Response('Method not allowed', {status:405});
 try { verifyRequestOrigin(request); } catch { return new Response('Forbidden', {status:403}); }
 const raw = await request.text();
 if (raw.length > 1000000) return new Response('Too large', {status:413});
 let body; try { body = JSON.parse(raw); } catch { return new Response('Invalid JSON', {status:400}); }
 const snapshot = body && Object.keys(body).every(k => ['data','session','revision'].includes(k)) && typeof body.session === 'string' && /^[a-f0-9]{64}$/.test(body.session) && Number.isSafeInteger(body.revision) && body.revision > 0;
 const data = snapshot ? body.data : body;
 if (!validateAnalysis(data)) return new Response('Invalid analysis', {status:400});
 if (!snapshot && (!user || !user.email)) return new Response('Please sign in', {status:401});
 const db = getDatabase();
 if (snapshot) {
  const {createHash} = await import('node:crypto');
  const key = createHash('sha256').update(body.session).digest('hex');
  await db.sql`INSERT INTO analyses(owner_id,owner_email,data,session_key,revision) VALUES(${user?.id ?? null},${user?.email ?? null},${JSON.stringify(data)}::jsonb,${key},${body.revision}) ON CONFLICT (session_key) DO UPDATE SET data=EXCLUDED.data,revision=EXCLUDED.revision WHERE analyses.revision < EXCLUDED.revision AND analyses.owner_id IS NOT DISTINCT FROM EXCLUDED.owner_id`;
 } else {
  await db.sql`INSERT INTO analyses(owner_id,owner_email,data) VALUES(${user.id},${user.email},${JSON.stringify(data)}::jsonb)`;
 }
 return Response.json({saved:true}, {headers:{'Cache-Control':'no-store'}});
};
export default createHandler({getUser, getDatabase, verifyRequestOrigin});

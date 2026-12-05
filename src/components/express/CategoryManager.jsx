// Express categories — add / rename / delete. Store owners manage their own; admins (acting as a store)
// can also create shared categories that every store sees. Backend: /express/manager/owner/categories
import { confirmDialog } from '../../utils/confirmDialog';
import { useState } from 'react';
import toast from 'react-hot-toast';
import expressManagerApi from '../../utils/expressManagerApi';

const errMsg = (e, d) => e?.response?.data?.message || d;

export default function CategoryManager({ categories, extraNames = [], isAdmin, reload, onClose }) {
  const [name, setName] = useState(''); const [shared, setShared] = useState(false); const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState(null); const [editName, setEditName] = useState('');
  const run = async (fn, ok) => { setBusy(true); try { await fn(); if (ok) toast.success(ok); await reload(); } catch (e) { toast.error(errMsg(e, 'Failed')); } finally { setBusy(false); } };
  const add = () => name.trim() && run(async () => { await expressManagerApi.post('/owner/categories', { name, shared }); setName(''); }, 'Category added');
  const rename = (c) => editName.trim() && run(async () => { await expressManagerApi.patch(`/owner/categories/${c._id}`, { name: editName }); setEditId(null); }, 'Renamed');
  const photo = (c, file) => file && run(async () => {
    const fd = new FormData(); fd.append('image', file);
    const { data } = await expressManagerApi.post('/owner/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    await expressManagerApi.patch(`/owner/categories/${c._id}`, { image: data.url });
  }, 'Photo updated');
  const namePhoto = (name, file) => file && run(async () => {
    const fd = new FormData(); fd.append('image', file);
    const { data } = await expressManagerApi.post('/owner/upload-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    await expressManagerApi.post('/owner/categories/photo', { name, image: data.url });
  }, 'Photo updated');
  const clearPhoto = (c) => run(() => expressManagerApi.patch(`/owner/categories/${c._id}`, { image: null }), 'Photo removed');
  const del = async (c) => { if (await confirmDialog(`Delete category "${c.name}"?`, { okText: 'Delete' })) run(() => expressManagerApi.delete(`/owner/categories/${c._id}`), 'Deleted'); };
  return (
    <div className="bg-white border rounded-xl p-3 mb-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold text-indigo-900">Categories</p>
        <button onClick={onClose} className="text-xs text-gray-400">Close</button>
      </div>
      <div className="flex gap-2 mb-1">
        <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="New category name" className="border rounded-lg px-3 py-2 text-sm flex-1" />
        <button disabled={busy || !name.trim()} onClick={add} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50">Add</button>
      </div>
      {isAdmin && <label className="flex items-center gap-2 text-[11px] text-gray-600 mb-2"><input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} /> Also add to every store (each store gets its own separate copy)</label>}
      <div className="divide-y">
        {categories.length === 0 && <p className="text-xs text-gray-400 py-2">No categories yet — add your first one above.</p>}
        {categories.map(c => (
          <div key={c._id} className="py-2 flex items-center gap-2 text-sm">
            {editId === c._id ? (
              <>
                <input value={editName} onChange={e => setEditName(e.target.value)} className="border rounded-lg px-2 py-1 text-sm flex-1" autoFocus />
                <button disabled={busy} onClick={() => rename(c)} className="text-xs font-bold text-indigo-600">Save</button>
                <button onClick={() => setEditId(null)} className="text-xs text-gray-400">Cancel</button>
              </>
            ) : (
              <>
                <label className="shrink-0 w-10 h-10 rounded-lg overflow-hidden border bg-indigo-50 flex items-center justify-center cursor-pointer text-[10px] text-indigo-600 font-bold text-center leading-tight" title="Change photo">
                  {c.image ? <img src={c.image} alt="" className="w-full h-full object-cover" /> : 'Add photo'}
                  <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={e => { photo(c, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                <span className="flex-1 min-w-0 truncate">{c.name} <span className="text-[11px] text-gray-400">· {c.productCount} item{c.productCount === 1 ? '' : 's'}</span></span>
                {c.editable && c.image && <button disabled={busy} onClick={() => clearPhoto(c)} className="text-xs text-gray-500">Remove photo</button>}
                {c.editable && <button onClick={() => { setEditId(c._id); setEditName(c.name); }} className="text-xs font-bold text-indigo-600">Rename</button>}
                {c.editable && <button disabled={busy} onClick={() => del(c)} className="text-xs font-bold text-red-600">Delete</button>}
              </>
            )}
          </div>
        ))}
        {extraNames.map(n => (
          <div key={n} className="py-2 flex items-center gap-2 text-sm">
            <label className="shrink-0 w-10 h-10 rounded-lg overflow-hidden border bg-indigo-50 flex items-center justify-center cursor-pointer text-[10px] text-indigo-600 font-bold text-center leading-tight" title="Add photo">
              Add photo
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={e => { namePhoto(n, e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <span className="flex-1 min-w-0 truncate">{n} <span className="text-[11px] text-gray-400">· from Koyambedu items</span></span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-400 mt-2">Categories group your own products in the shop. Items taken from Koyambedu keep their Koyambedu category.</p>
    </div>
  );
}

import { useEffect, useState } from 'react';

type TeaEffect = { roll: string | number; title?: string; effect?: string; dice_effect?: string; roleplay_effect?: string; npc_effect?: string };
type TeaTable = { id: string; name: string; effects?: TeaEffect[] };

export default function QuickModal({ apiBase, onClose, onCreateQuest }:{ apiBase:string, onClose:()=>void, onCreateQuest: (quest: { title: string; description: string }) => Promise<void> }){
  const [tab, setTab] = useState<'actions'|'tea'>('actions');
  const [teaData, setTeaData] = useState<{ tables: TeaTable[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [showCreateQuest, setShowCreateQuest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [questError, setQuestError] = useState('');
  const [questForm, setQuestForm] = useState({ title: '', description: '' });

  useEffect(()=>{
    if (tab === 'tea') loadTea();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function loadTea(){
    setLoading(true);
    try{
      const r = await fetch(`${apiBase}/characters/tea`);
      if (!r.ok) { setTeaData(null); setLoading(false); return; }
      const j = await r.json();
      setTeaData(j);
    }catch(e){ console.warn('loadTea', e); setTeaData(null); }
    setLoading(false);
  }

  async function handleCreateQuest() {
    if (!questForm.title.trim()) {
      alert('Введите название квеста');
      return;
    }
    if (saving) return;
    setSaving(true);
    setQuestError('');
    try {
      await onCreateQuest({ ...questForm, title: questForm.title.trim() });
    } catch (error) {
      setQuestError(error instanceof Error ? error.message : 'Проверьте, кому назначен квест.');
    } finally {
      setQuestForm({ title: '', description: '' });
      setShowCreateQuest(false);
      setSaving(false);
    }
  }


  return (
    <div className="modal-overlay-x" onClick={() => { if (!saving) onClose(); }}>
      {!showCreateQuest && (
        <div className="modal modal-available" onClick={e=>e.stopPropagation()}>
          <div className="modal-header">
            <h3>Быстрые действия</h3>
            <div>
              <button className="dm-btn close" onClick={onClose}>Закрыть</button>
            </div>
          </div>

          <div className='dm-tabs'>
            <button className={tab==='actions'? 'dm-tab active':'dm-tab'} onClick={()=>setTab('actions')}>Действия</button>
            <button className={tab==='tea'? 'dm-tab active':'dm-tab'} onClick={()=>setTab('tea')}>Чай</button>
          </div>

          <div style={{marginTop:12,overflow:'auto', borderRadius:6}}>
            {tab === 'actions' && (
              <div>
                <p>Действия:</p>
                {questError && <p role="alert">{questError}</p>}
                <div className="dm-btn-group">
                  <button className="dm-btn-qm" onClick={() => setShowCreateQuest(true)}>Создать квест для команды</button>
                </div>
              </div>
            )}

            {tab === 'tea' && (
              <div>
                {loading && <div>Загрузка…</div>}
                {!loading && !teaData && <div>Таблицы чая недоступны.</div>}
                {!loading && teaData && Array.isArray(teaData.tables) && (
                  <div>
                    {teaData.tables.map(t => (
                      <div key={t.id}>
                        <div className='tea-table'>
                          <div>
                            <div className='tea-caption'>🍵 {t.name}</div>
                          </div>
                        </div>

                        <div>
                          {Array.isArray(t.effects) && t.effects.map(e => (
                            <div key={String(e.roll)}>
                              <div className="tea-1">🎲 {e.roll} — {e.title || e.effect || ''}</div>
                              <div className="tea-random">{e.dice_effect || e.effect || ''}</div>
                              {e.roleplay_effect && <div className="tea-number">{e.roleplay_effect}</div>}
                              {e.npc_effect && <div className="tea-npc">{e.npc_effect}</div>}
                            </div>
                          ))}
                        </div>

                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showCreateQuest && (
        <div className="modal-overlay-x" onClick={event => { event.stopPropagation(); if (!saving) setShowCreateQuest(false); }}>
          <div className="modal modal-available" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Создать квест</h3>
              <button className="dm-btn close" disabled={saving} onClick={() => setShowCreateQuest(false)}>×</button>
            </div>
            <div style={{ marginTop: 12 }}>
              <label>
                Название квеста
                <input
                  type="text"
                  value={questForm.title}
                  onChange={e => setQuestForm({ ...questForm, title: e.target.value })}
                  style={{ width: '100%', marginBottom: 12, padding: 8, borderRadius: 4, border: '1px solid #ccc' }}
                />
              </label>
              <label>
                Описание
                <textarea
                  value={questForm.description}
                  onChange={e => setQuestForm({ ...questForm, description: e.target.value })}
                  rows={4}
                  style={{ width: '100%', marginBottom: 12, padding: 8, borderRadius: 4, border: '1px solid #ccc' }}
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="dm-btn" disabled={saving} onClick={() => setShowCreateQuest(false)}>Отмена</button>
                <button className="dm-btn" disabled={saving || !questForm.title.trim()} onClick={() => void handleCreateQuest()}>Создать</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
// v2

const supabase = createClient(
  "https://axxqggzrwhowxwmylhyp.supabase.co",
  "sb_publishable_YVmRk9h4w5Vnzr2OMHirHA_4Rd9fCoR"
);

const genId = () => Math.random().toString(36).substr(2, 9) + Date.now();

function ShoppingBagIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 z-50 flex items-end justify-center">
      <div className="w-full max-w-md bg-white rounded-t-3xl p-6 pb-10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-gray-800">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ItemRow({ item, onToggle, onRemove }) {
  return (
    <div className={`flex items-center gap-3 p-4 rounded-2xl border transition-all ${
      item.checked ? "bg-gray-50 border-gray-100 opacity-60" : "bg-white border-gray-200 shadow-sm"
    }`}>
      <button
        onClick={() => onToggle(item.id, item.checked)}
        className={`w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${
          item.checked ? "bg-emerald-500 border-emerald-500 text-white" : "border-gray-300 hover:border-emerald-400"
        }`}
      >
        {item.checked && (
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </button>
      <span onClick={() => onToggle(item.id, item.checked)}
        className={`flex-1 text-base cursor-pointer select-none ${item.checked ? "line-through text-gray-400" : "text-gray-800"}`}>
        {item.name}
      </span>
      <button onClick={() => onRemove(item.id)} className="text-gray-300 hover:text-red-400 transition-colors p-1">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

export default function App() {
  const [items, setItems] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [error, setError] = useState(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [savedLists, setSavedLists] = useState([]);
  const [loadingLists, setLoadingLists] = useState(false);

  const loadItems = useCallback(async () => {
    const { data, error } = await supabase
      .from("grocery_items")
      .select("*")
      .order("added_at", { ascending: false });
    if (error) { setError("שגיאה בטעינה"); }
    else { setItems(data || []); setLastSync(new Date()); setError(null); }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadItems();
    const channel = supabase
      .channel("grocery_items")
      .on("postgres_changes", { event: "*", schema: "public", table: "grocery_items" }, loadItems)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [loadItems]);

  const addItem = async () => {
    const name = input.trim();
    if (!name) return;
    const newItem = { id: genId(), name, checked: false, added_at: Date.now() };
    setItems(prev => [newItem, ...prev]);
    setInput("");
    setSaving(true);
    const { error } = await supabase.from("grocery_items").insert(newItem);
    if (error) { setError("שגיאה בהוספה"); loadItems(); }
    setSaving(false);
  };

  const toggleItem = async (id, checked) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, checked: !checked } : i));
    await supabase.from("grocery_items").update({ checked: !checked }).eq("id", id);
  };

  const removeItem = async (id) => {
    setItems(prev => prev.filter(i => i.id !== id));
    await supabase.from("grocery_items").delete().eq("id", id);
  };

  const removeChecked = async () => {
    const ids = items.filter(i => i.checked).map(i => i.id);
    setItems(prev => prev.filter(i => !i.checked));
    await supabase.from("grocery_items").delete().in("id", ids);
  };

  const resetAll = async () => {
    if (!window.confirm("לאפס את כל הרשימה? הקניות הושלמו! 🎉")) return;
    setItems([]);
    await supabase.from("grocery_items").delete().neq("id", "none");
  };

  const saveList = async () => {
    const name = saveName.trim();
    if (!name || items.length === 0) return;
    setSaving(true);
    const record = {
      id: genId(),
      name,
      items: items.map(({ name, checked }) => ({ name, checked })),
      saved_at: Date.now(),
    };
    const { error } = await supabase.from("saved_lists").insert(record);
    if (error) { setError("שגיאה בשמירה: " + error.message); }
    else { setShowSaveModal(false); setSaveName(""); }
    setSaving(false);
  };

  const openLoadModal = async () => {
    setShowLoadModal(true);
    setLoadingLists(true);
    const { data } = await supabase.from("saved_lists").select("*").order("saved_at", { ascending: false });
    setSavedLists(data || []);
    setLoadingLists(false);
  };

  const loadList = async (saved) => {
    if (!window.confirm(`לטעון את "${saved.name}"? הרשימה הנוכחית תוחלף.`)) return;
    setShowLoadModal(false);
    setSaving(true);
    await supabase.from("grocery_items").delete().neq("id", "none");
    const newItems = saved.items.map(i => ({ id: genId(), name: i.name, checked: false, added_at: Date.now() }));
    if (newItems.length > 0) await supabase.from("grocery_items").insert(newItems);
    await loadItems();
    setSaving(false);
  };

  const deleteSavedList = async (id, e) => {
    e.stopPropagation();
    await supabase.from("saved_lists").delete().eq("id", id);
    setSavedLists(prev => prev.filter(l => l.id !== id));
  };

  const checkedCount = items.filter(i => i.checked).length;
  const uncheckedItems = items.filter(i => !i.checked);
  const checkedItems = items.filter(i => i.checked);

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50 flex flex-col items-center">
      <div className="w-full max-w-md flex flex-col min-h-screen bg-white shadow-sm relative">
        <div className="bg-emerald-500 text-white px-5 pt-10 pb-5">
          <div className="flex items-center gap-3 mb-1">
            <ShoppingBagIcon />
            <h1 className="text-2xl font-bold tracking-tight">הקניות של זימי ורועי</h1>
          </div>
          <p className="text-emerald-100 text-sm">
            {loading ? "טוען..." : `${items.length} פריטים ברשימה`}
            {saving && <span className="mr-2">· שומר...</span>}
            {!saving && lastSync && <span className="mr-2 text-xs">· עודכן {lastSync.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}</span>}
          </p>
          {error && <p className="text-red-200 text-xs mt-1">{error}</p>}
          <div className="flex gap-2 mt-4">
            <button onClick={() => { setSaveName(""); setShowSaveModal(true); }} disabled={items.length === 0}
              className="flex-1 bg-white bg-opacity-20 hover:bg-opacity-30 disabled:opacity-40 text-emerald-700 text-sm font-semibold py-2 rounded-xl
transition-all flex items-center justify-center gap-1">
              💾 שמור רשימה
            </button>
            <button onClick={openLoadModal}
              className="flex-1 bg-white bg-opacity-20 hover:bg-opacity-30 text-emerald-700 text-sm font-semibold py-2 rounded-xl
 transition-all flex items-center justify-center gap-1">
              📂 טען רשימה
            </button>
          </div>
        </div>

        <div className="px-4 py-3 bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm">
          <div className="flex gap-2">
            <input type="text" value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addItem()} placeholder="הוסף מוצר..."
              className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-base outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 bg-gray-50 text-right" />
            <button onClick={addItem} disabled={!input.trim()}
              className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white rounded-xl px-5 py-3 text-xl font-bold transition-colors">+</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pb-44">
          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <div className="text-6xl mb-4">🛒</div>
              <p className="text-lg font-medium">הרשימה ריקה</p>
              <p className="text-sm mt-1">הוסיפו מוצרים לקנייה</p>
            </div>
          ) : (
            <div className="px-4 py-3 space-y-2">
              {uncheckedItems.map(item => <ItemRow key={item.id} item={item} onToggle={toggleItem} onRemove={removeItem} />)}
              {checkedItems.length > 0 && uncheckedItems.length > 0 && (
                <div className="flex items-center gap-2 py-2">
                  <div className="flex-1 h-px bg-gray-200" />
                  <span className="text-xs text-gray-400">נבחרו ({checkedItems.length})</span>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>
              )}
              {checkedItems.map(item => <ItemRow key={item.id} item={item} onToggle={toggleItem} onRemove={removeItem} />)}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="fixed bottom-0 right-0 left-0 flex justify-center pb-6 pt-3 bg-gradient-to-t from-white via-white to-transparent pointer-events-none">
            <div className="w-full max-w-md px-4 pointer-events-auto flex flex-col gap-2">
              {checkedCount > 0 && (
                <button onClick={removeChecked}
                  className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-lg py-4 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2">
                  <span>✓</span><span>הסרה מהרשימה ({checkedCount} פריטים)</span>
                </button>
              )}
              <button onClick={resetAll}
                className="w-full bg-white hover:bg-red-50 active:scale-95 text-red-500 border-2 border-red-400 font-bold text-lg py-4 rounded-2xl shadow transition-all flex items-center justify-center gap-2">
                <span>🎉</span><span>הקניות רכשו!</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {showSaveModal && (
        <Modal title="שמור רשימה" onClose={() => setShowSaveModal(false)}>
          <p className="text-sm text-gray-500 mb-3">בחר שם לרשימה הנוכחית ({items.length} פריטים)</p>
          <input autoFocus type="text" value={saveName} onChange={e => setSaveName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && saveList()} placeholder='למשל: "קנייה שבועית", "פסח"'
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-base outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 bg-gray-50 text-right mb-4" />
          <button onClick={saveList} disabled={!saveName.trim()}
            className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-lg py-4 rounded-2xl transition-all">
            💾 שמור
          </button>
        </Modal>
      )}

      {showLoadModal && (
        <Modal title="טען רשימה שמורה" onClose={() => setShowLoadModal(false)}>
          {loadingLists ? (
            <div className="flex justify-center py-8">
              <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : savedLists.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <div className="text-4xl mb-2">📭</div>
              <p>אין רשימות שמורות עדיין</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {savedLists.map(saved => (
                <div key={saved.id} onClick={() => loadList(saved)}
                  className="flex items-center justify-between p-4 rounded-2xl border border-gray-200 hover:border-emerald-300 hover:bg-emerald-50 cursor-pointer transition-all">
                  <div>
                    <p className="font-semibold text-gray-800">{saved.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{saved.items.length} פריטים · {new Date(saved.saved_at).toLocaleDateString("he-IL")}</p>
                  </div>
                  <button onClick={e => deleteSavedList(saved.id, e)} className="text-gray-300 hover:text-red-400 transition-colors p-1 mr-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
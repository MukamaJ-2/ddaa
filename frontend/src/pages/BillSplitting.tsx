import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  Plus,
  Trash2,
  Check,
  Copy,
  Receipt,
  UserPlus,
  DollarSign,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

/* ───────── Types ───────── */

interface SplitPerson {
  id: string;
  name: string;
}

interface SplitItem {
  id: string;
  description: string;
  amount: number;
  assignedTo: string[]; // person IDs
}

interface SplitSession {
  id: string;
  title: string;
  date: string;
  totalAmount: number;
  people: SplitPerson[];
  items: SplitItem[];
}

/* ───────── Helpers ───────── */

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency: "UGX",
    maximumFractionDigits: 0,
  }).format(amount);
}

function generateId(): string {
  return `split-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const STORAGE_KEY = "uniguard.billSplits";

function loadSessions(): SplitSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveSessions(sessions: SplitSession[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

/* ───────── Person Balances ───────── */

function computeBalances(session: SplitSession): { person: SplitPerson; owed: number }[] {
  return session.people.map((person) => {
    const owed = session.items.reduce((sum, item) => {
      if (item.assignedTo.includes(person.id)) {
        return sum + item.amount / item.assignedTo.length;
      }
      return sum;
    }, 0);
    return { person, owed: Math.round(owed) };
  });
}

/* ───────── Components ───────── */

function SplitCard({
  session,
  onDelete,
  onView,
}: {
  session: SplitSession;
  onDelete: () => void;
  onView: () => void;
}) {
  const balances = computeBalances(session);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl p-5 border border-border hover:glass-card-glow transition-all cursor-pointer"
      onClick={onView}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10">
            <Receipt className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">{session.title}</h3>
            <p className="text-xs text-muted-foreground">{session.date}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-mono font-bold text-foreground">{formatCurrency(session.totalAmount)}</p>
          <p className="text-xs text-muted-foreground">{session.people.length} people</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-2">
        {balances.map(({ person, owed }) => (
          <span
            key={person.id}
            className="text-xs px-2 py-1 rounded-full bg-muted/30 text-muted-foreground"
          >
            {person.name}: {formatCurrency(owed)}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

/* ───────── Main Page ───────── */

export default function BillSplitting() {
  const [sessions, setSessions] = useState<SplitSession[]>(() => loadSessions());
  const [showCreate, setShowCreate] = useState(false);
  const [activeSession, setActiveSession] = useState<SplitSession | null>(null);

  // New session form
  const [newTitle, setNewTitle] = useState("");
  const [newPeople, setNewPeople] = useState<SplitPerson[]>([
    { id: generateId(), name: "" },
    { id: generateId(), name: "" },
  ]);
  const [newItems, setNewItems] = useState<SplitItem[]>([
    { id: generateId(), description: "", amount: 0, assignedTo: [] },
  ]);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const handleAddPerson = () => {
    setNewPeople([...newPeople, { id: generateId(), name: "" }]);
  };

  const handleRemovePerson = (id: string) => {
    if (newPeople.length <= 2) return;
    setNewPeople(newPeople.filter((p) => p.id !== id));
    setNewItems(
      newItems.map((item) => ({
        ...item,
        assignedTo: item.assignedTo.filter((pid) => pid !== id),
      }))
    );
  };

  const handleAddItem = () => {
    setNewItems([...newItems, { id: generateId(), description: "", amount: 0, assignedTo: [] }]);
  };

  const handleRemoveItem = (id: string) => {
    if (newItems.length <= 1) return;
    setNewItems(newItems.filter((i) => i.id !== id));
  };

  const handleToggleAssign = (itemId: string, personId: string) => {
    setNewItems(
      newItems.map((item) => {
        if (item.id !== itemId) return item;
        const assigned = item.assignedTo.includes(personId)
          ? item.assignedTo.filter((id) => id !== personId)
          : [...item.assignedTo, personId];
        return { ...item, assignedTo: assigned };
      })
    );
  };

  const handleSplitEvenly = (itemId: string) => {
    setNewItems(
      newItems.map((item) => {
        if (item.id !== itemId) return item;
        return { ...item, assignedTo: newPeople.map((p) => p.id) };
      })
    );
  };

  const handleCreateSession = () => {
    const validPeople = newPeople.filter((p) => p.name.trim());
    const validItems = newItems.filter((i) => i.description.trim() && i.amount > 0);

    if (!newTitle.trim()) {
      toast({ title: "Enter a title", variant: "destructive" });
      return;
    }
    if (validPeople.length < 2) {
      toast({ title: "Add at least 2 people", variant: "destructive" });
      return;
    }
    if (validItems.length === 0) {
      toast({ title: "Add at least 1 item", variant: "destructive" });
      return;
    }

    const session: SplitSession = {
      id: generateId(),
      title: newTitle,
      date: new Date().toLocaleDateString("en-UG"),
      totalAmount: validItems.reduce((sum, i) => sum + i.amount, 0),
      people: validPeople,
      items: validItems,
    };

    setSessions([session, ...sessions]);
    setShowCreate(false);
    setNewTitle("");
    setNewPeople([{ id: generateId(), name: "" }, { id: generateId(), name: "" }]);
    setNewItems([{ id: generateId(), description: "", amount: 0, assignedTo: [] }]);
    toast({ title: "Bill split created!" });
  };

  const handleDeleteSession = (id: string) => {
    setSessions(sessions.filter((s) => s.id !== id));
    if (activeSession?.id === id) setActiveSession(null);
    toast({ title: "Split deleted" });
  };

  const handleCopySummary = (session: SplitSession) => {
    const balances = computeBalances(session);
    const lines = [
      `Bill Split: ${session.title}`,
      `Total: ${formatCurrency(session.totalAmount)}`,
      "",
      ...balances.map((b) => `${b.person.name} owes ${formatCurrency(b.owed)}`),
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    toast({ title: "Copied to clipboard!" });
  };

  return (
    <AppLayout>
      <div className="min-h-screen p-4 sm:p-6 space-y-4 sm:space-y-6">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow-sm">
                <Users className="w-6 h-6 text-primary-foreground" />
              </div>
              Bill Splitting
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Split bills and track who owes what
            </p>
          </div>
          <Button
            className="bg-gradient-primary hover:opacity-90"
            onClick={() => setShowCreate(!showCreate)}
          >
            <Plus className="w-4 h-4 mr-2" />
            New Split
          </Button>
        </motion.header>

        {/* Create Form */}
        <AnimatePresence>
          {showCreate && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="glass-card rounded-2xl p-6 border border-border space-y-5 overflow-hidden"
            >
              <h2 className="font-display text-lg font-semibold text-foreground">Create Bill Split</h2>

              {/* Title */}
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wider mb-1 block">Title</label>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Dinner at Cafe Javas"
                  className="w-full px-3 py-2 bg-muted/30 rounded-lg text-foreground text-sm border border-border focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              {/* People */}
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wider mb-2 block">People</label>
                <div className="space-y-2">
                  {newPeople.map((person, idx) => (
                    <div key={person.id} className="flex items-center gap-2">
                      <input
                        value={person.name}
                        onChange={(e) => {
                          const updated = [...newPeople];
                          updated[idx] = { ...person, name: e.target.value };
                          setNewPeople(updated);
                        }}
                        placeholder={`Person ${idx + 1}`}
                        className="flex-1 px-3 py-2 bg-muted/30 rounded-lg text-foreground text-sm border border-border focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      {newPeople.length > 2 && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePerson(person.id)}>
                          <Trash2 className="w-3.5 h-3.5 text-destructive" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <Button variant="ghost" size="sm" className="mt-2 text-xs" onClick={handleAddPerson}>
                  <UserPlus className="w-3.5 h-3.5 mr-1" /> Add person
                </Button>
              </div>

              {/* Items */}
              <div>
                <label className="text-xs text-muted-foreground uppercase tracking-wider mb-2 block">Items</label>
                <div className="space-y-3">
                  {newItems.map((item, idx) => (
                    <div key={item.id} className="glass-card rounded-xl p-3 border border-border/50 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          value={item.description}
                          onChange={(e) => {
                            const updated = [...newItems];
                            updated[idx] = { ...item, description: e.target.value };
                            setNewItems(updated);
                          }}
                          placeholder="Item description"
                          className="flex-1 px-3 py-2 bg-muted/30 rounded-lg text-foreground text-sm border border-border focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                        <div className="relative">
                          <DollarSign className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                          <input
                            type="number"
                            value={item.amount || ""}
                            onChange={(e) => {
                              const updated = [...newItems];
                              updated[idx] = { ...item, amount: Number(e.target.value) || 0 };
                              setNewItems(updated);
                            }}
                            placeholder="Amount"
                            className="w-28 pl-7 pr-3 py-2 bg-muted/30 rounded-lg text-foreground text-sm border border-border focus:outline-none focus:ring-2 focus:ring-primary/50 font-mono"
                          />
                        </div>
                        {newItems.length > 1 && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemoveItem(item.id)}>
                            <Trash2 className="w-3.5 h-3.5 text-destructive" />
                          </Button>
                        )}
                      </div>
                      {/* Assign to people */}
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-[10px] h-6 px-2"
                          onClick={() => handleSplitEvenly(item.id)}
                        >
                          Split evenly
                        </Button>
                        {newPeople.filter((p) => p.name.trim()).map((person) => (
                          <button
                            key={person.id}
                            onClick={() => handleToggleAssign(item.id, person.id)}
                            className={cn(
                              "text-[10px] px-2 py-1 rounded-full border transition-all",
                              item.assignedTo.includes(person.id)
                                ? "bg-primary/20 border-primary/50 text-primary"
                                : "bg-muted/20 border-border text-muted-foreground hover:border-primary/30"
                            )}
                          >
                            {person.name}
                            {item.assignedTo.includes(person.id) && <Check className="w-2.5 h-2.5 inline ml-1" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" size="sm" className="mt-2 text-xs" onClick={handleAddItem}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add item
                </Button>
              </div>

              {/* Total */}
              <div className="flex items-center justify-between border-t border-border pt-4">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="font-mono text-xl font-bold text-foreground">
                  {formatCurrency(newItems.reduce((sum, i) => sum + i.amount, 0))}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button className="flex-1 bg-gradient-primary hover:opacity-90" onClick={handleCreateSession}>
                  Create Split
                </Button>
                <Button variant="outline" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Session Detail */}
        {activeSession && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 border border-border space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">{activeSession.title}</h2>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => handleCopySummary(activeSession)}>
                  <Copy className="w-3.5 h-3.5 mr-1" /> Copy summary
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setActiveSession(null)}>
                  <ChevronUp className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Items breakdown */}
            <div className="space-y-2">
              {activeSession.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/20">
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.description}</p>
                    <p className="text-xs text-muted-foreground">
                      Split between: {activeSession.people
                        .filter((p) => item.assignedTo.includes(p.id))
                        .map((p) => p.name)
                        .join(", ") || "unassigned"}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold">{formatCurrency(item.amount)}</span>
                </div>
              ))}
            </div>

            {/* Balances */}
            <div className="border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Who owes what</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {computeBalances(activeSession).map(({ person, owed }) => (
                  <div key={person.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/20">
                    <span className="text-sm text-foreground font-medium">{person.name}</span>
                    <span className="font-mono text-sm font-bold text-destructive">{formatCurrency(owed)}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Sessions List */}
        {sessions.length > 0 ? (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-foreground">Your Splits</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sessions.map((session) => (
                <SplitCard
                  key={session.id}
                  session={session}
                  onDelete={() => handleDeleteSession(session.id)}
                  onView={() => setActiveSession(session)}
                />
              ))}
            </div>
          </div>
        ) : (
          !showCreate && (
            <div className="glass-card rounded-xl p-8 text-center space-y-2">
              <Users className="w-12 h-12 mx-auto text-muted-foreground/50" />
              <p className="text-foreground font-medium">No bill splits yet</p>
              <p className="text-muted-foreground text-sm">
                Create a new split to track shared expenses with friends and family.
              </p>
            </div>
          )
        )}
      </div>
    </AppLayout>
  );
}

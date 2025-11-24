import React, { useState, useEffect } from 'react';
// CORRECTION : Importation ajustée pour une meilleure compatibilité dans certains environnements
import * as SupabaseJs from '@supabase/supabase-js';
import { Check, X, Clock, Plus, Trash2, ChevronLeft, ChevronRight, User, MapPin, Lock, Unlock, AlertCircle } from 'lucide-react';

// ---------------------------------------------------------
// CONFIGURATION SUPABASE
// Remplacez ces valeurs par celles de votre projet Supabase
// (Paramètres > API)
// ---------------------------------------------------------
const supabaseUrl = 'https://rmdwblejurocywsqztbo.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJtZHdibGVqdXJvY3l3c3F6dGJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM3NzE1ODQsImV4cCI6MjA3OTM0NzU4NH0.h18f7Tj1ysDOFlDXpjUqNTc9TNdGjE4JPBIdPZv5mSk';
const supabase = SupabaseJs.createClient(supabaseUrl, supabaseKey);

// --- Types ---
type BookingStatus = 'pending' | 'approved' | 'rejected';

interface Booking {
  id: string;
  name: string;
  startDate: string; // Mapping depuis start_date (SQL)
  endDate: string;   // Mapping depuis end_date (SQL)
  status: BookingStatus;
  createdAt: string;
  userId?: string;   // Mapping depuis user_id (SQL)
}

interface ChatMessage {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatAuthor, setChatAuthor] = useState('');
  const [chatContent, setChatContent] = useState('');
  const [chatSubmitting, setChatSubmitting] = useState(false);

  const resortName = 'Avoriaz';

  const pendingCount = bookings.filter(b => b.status === 'pending').length;
  const approvedCount = bookings.filter(b => b.status === 'approved').length;
  
  // Modals & États UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  
  // État du formulaire
  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // --- Authentification Anonyme ---
  useEffect(() => {
    const initAuth = async () => {
      // On vérifie si une session existe déjà
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session) {
        setUser(session.user);
      } else {
        // Sinon on connecte en anonyme
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error) console.error("Erreur Auth:", error);
        if (data.user) setUser(data.user);
      }

      // Écoute les changements d'auth
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
      });

      return () => subscription.unsubscribe();
    };

    initAuth();
  }, []);

  const fetchChatMessages = async () => {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('Erreur chat:', error);
      return;
    }

    if (data) {
      const formatted: ChatMessage[] = data.map((item: any) => ({
        id: item.id,
        author: item.author,
        content: item.content,
        createdAt: item.created_at,
      }));
      setChatMessages(formatted.reverse());
    }
  };

  // --- Chargement des données & Realtime ---
  useEffect(() => {
    fetchBookings();
    fetchChatMessages();

    const bookingsChannel = supabase
      .channel('bookings-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        fetchBookings();
      })
      .subscribe();

    const chatChannel = supabase
      .channel('chat-messages')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        fetchChatMessages();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(bookingsChannel);
      supabase.removeChannel(chatChannel);
    };
  }, []);

  const fetchBookings = async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .order('start_date', { ascending: true });

    if (error) {
      console.error("Erreur chargement:", error);
    } else if (data) {
      // On transforme les données SQL (snake_case) en CamelCase pour notre app
      const formatted: Booking[] = data.map((item: any) => ({
        id: item.id,
        name: item.name,
        startDate: item.start_date,
        endDate: item.end_date,
        status: item.status,
        createdAt: item.created_at,
        userId: item.user_id
      }));
      setBookings(formatted);
    }
  };

  // --- Logique Calendrier ---
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    let day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1;
  };

  const changeMonth = (offset: number) => {
    const newDate = new Date(currentDate.setMonth(currentDate.getMonth() + offset));
    setCurrentDate(new Date(newDate));
  };

  // --- Actions ---
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Le mot de passe simple 'admin' est uniquement pour l'exemple
    if (adminPasswordInput.toLowerCase() === 'admin') {
      setIsAdminMode(true);
      setShowAdminLogin(false);
      setAdminPasswordInput('');
    } else {
      // Remplacé 'alert' par une gestion d'erreur dans la modal
      setAdminPasswordInput('');
      alert("Mauvais mot de passe !"); // Pour l'environnement de la sandbox, on conserve alert() ici
    }
  };

  // Vérif conflits
  useEffect(() => {
    if (newStart && newEnd) {
      // On ne vérifie que les réservations déjà approuvées
      const conflict = bookings.find(b => 
        b.status === 'approved' &&
        newStart <= b.endDate && 
        newEnd >= b.startDate
      );
      
      if (conflict) {
        setFormError(`Occupé : Validé pour ${conflict.name} du ${new Date(conflict.startDate).toLocaleDateString()} au ${new Date(conflict.endDate).toLocaleDateString()}`);
      } else if (newStart > newEnd) {
        setFormError("La date de départ doit être après l'arrivée.");
      } else {
        setFormError(null);
      }
    }
  }, [newStart, newEnd, bookings]);

  const handleAddBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName || !newStart || !newEnd || formError) return;

    setLoading(true);
    
    const { error } = await supabase
      .from('bookings')
      .insert([
        {
          name: newName,
          start_date: newStart,
          end_date: newEnd,
          status: 'pending',
          user_id: user.id // Supabase Auth ID
        }
      ]);

    if (error) {
      console.error("Erreur d'ajout", error);
      alert("Erreur lors de l'ajout");
    } else {
      setIsModalOpen(false);
      setNewName('');
      setNewStart('');
      setNewEnd('');
    }
    setLoading(false);
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatAuthor.trim() || !chatContent.trim()) return;

    setChatSubmitting(true);
    const { data, error } = await supabase
      .from('messages')
      .insert([
        {
          author: chatAuthor.trim(),
          content: chatContent.trim(),
        }
      ])
      .select()
      .single();

    if (error) {
      console.error('Erreur message', error);
      alert("Impossible d'envoyer le message");
    } else {
      if (data) {
        setChatMessages(prev => [...prev, {
          id: data.id,
          author: data.author,
          content: data.content,
          createdAt: data.created_at,
        }]);
      }
      setChatContent('');
    }
    setChatSubmitting(false);
  };

  const updateStatus = async (id: string, status: BookingStatus) => {
    if (!isAdminMode) return;
    
    const { error } = await supabase
      .from('bookings')
      .update({ status })
      .eq('id', id);

    if (error) console.error("Erreur update", error);
  };

  const handleDeleteClick = (id: string, bookingUserId?: string) => {
    // Peut supprimer si Admin OU si c'est sa propre réservation
    const canDelete = isAdminMode || (user && user.id === bookingUserId);
    if (!canDelete) return;

    if (deleteConfirmId === id) {
      performDelete(id, bookingUserId);
    } else {
      // Affiche le bouton de confirmation pendant 3 secondes
      setDeleteConfirmId(id);
      setTimeout(() => setDeleteConfirmId(null), 3000);
    }
  };

  const performDelete = async (id: string, bookingUserId?: string) => {
    // Sécurité côté client : seul le propriétaire (ou l'admin) peut tenter la suppression
    if (!isAdminMode) {
      if (!user || !bookingUserId || user.id !== bookingUserId) {
        setDeleteConfirmId(null);
        return;
      }
    }

    let deleteQuery = supabase
      .from('bookings')
      .delete()
      .eq('id', id);

    if (!isAdminMode && bookingUserId) {
      deleteQuery = deleteQuery.eq('user_id', bookingUserId);
    }

    const { error } = await deleteQuery;

    if (error) console.error("Erreur delete", error);
    setDeleteConfirmId(null);
  };

  // --- UI Helpers ---
  const getStatusColor = (status: BookingStatus) => {
    switch (status) {
      case 'approved': return 'bg-emerald-500/20 text-emerald-100 border-emerald-500/30';
      case 'rejected': return 'bg-rose-500/10 text-rose-300 border-rose-500/20 decoration-slice line-through opacity-70';
      default: return 'bg-amber-500/20 text-amber-100 border-amber-500/30';
    }
  };

  const getCardStatusColor = (status: BookingStatus) => {
    switch (status) {
        case 'approved': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
        case 'rejected': return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
        default: return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      }
  }

  const getStatusLabel = (status: BookingStatus) => {
    switch (status) {
      case 'approved': return 'Validé';
      case 'rejected': return 'Refusé';
      default: return 'En attente';
    }
  };

  const getBookingsForDay = (day: number) => {
    const currentMonthStr = (currentDate.getMonth() + 1).toString().padStart(2, '0');
    const currentYear = currentDate.getFullYear();
    const dateStr = `${currentYear}-${currentMonthStr}-${day.toString().padStart(2, '0')}`;

    return bookings.filter(b => dateStr >= b.startDate && dateStr <= b.endDate);
  };

  const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

  const renderCalendar = () => {
    const daysInMonth = getDaysInMonth(currentDate);
    const firstDay = getFirstDayOfMonth(currentDate);
    const days = [];
    const today = new Date();
    const isCurrentMonth = today.getMonth() === currentDate.getMonth() && today.getFullYear() === currentDate.getFullYear();

    // Jours vides
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} className="min-h-[6rem] sm:h-32 bg-slate-900/30 border-r border-b border-white/5 last:border-r-0"></div>);
    }

    // Jours du mois
    for (let day = 1; day <= daysInMonth; day++) {
      const dayBookings = getBookingsForDay(day);
      const isToday = isCurrentMonth && today.getDate() === day;

      days.push(
        <div key={day} className={`min-h-[6rem] sm:h-32 border-r border-b border-white/5 p-2 sm:p-3 relative transition-colors group ${isToday ? 'bg-indigo-500/10' : 'hover:bg-white/5'}`}>
          <span className={`text-sm font-semibold block mb-2 w-7 h-7 flex items-center justify-center rounded-full ${isToday ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/40' : 'text-slate-400'}`}>{day}</span>
          <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[calc(100%-2.5rem)] scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
            {dayBookings.map(b => (
              <div key={b.id} className={`text-[10px] sm:text-xs px-2 py-1 rounded-md border backdrop-blur-md shadow-sm truncate ${getStatusColor(b.status)}`} title={b.name}>
                {b.name}
              </div>
            ))}
          </div>
        </div>
      );
    }
    return days;
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 font-['Inter',sans-serif] relative overflow-hidden selection:bg-indigo-500/30">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/20 via-slate-950 to-slate-950" />
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150 mix-blend-overlay pointer-events-none"></div>

      {/* Glow Effects */}
      <div className="absolute -top-40 -right-40 w-96 h-96 bg-indigo-500/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute top-40 -left-20 w-72 h-72 bg-sky-500/10 rounded-full blur-[80px] pointer-events-none" />

      <div className="relative z-10">
        <header className="px-4 pt-10 pb-8">
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-[2rem] shadow-2xl overflow-hidden">
              <div className="px-6 sm:px-10 py-8 flex flex-col lg:flex-row gap-8 lg:gap-12">
                <div className="flex-1 space-y-6">
                  <div className="flex items-start gap-5">
                    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/30">
                      <MapPin size={28} strokeWidth={2.5} />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300 mb-1">{resortName} · Portes du Soleil</p>
                      <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight">Le Chalet</h1>
                    </div>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-lg max-w-2xl font-light">
                    Bienvenue sur le planning familial. Consultez les disponibilités, réservez votre semaine de ski et discutez avec la famille.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:items-center pt-2">
                    {isAdminMode ? (
                      <button onClick={() => setIsAdminMode(false)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-2.5 text-sm font-medium text-emerald-300 shadow-sm transition-colors hover:bg-emerald-500/20">
                        <Unlock size={18} /> Mode Responsable
                      </button>
                    ) : (
                      <button onClick={() => setShowAdminLogin(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-300 shadow-sm hover:bg-white/10 transition-colors">
                        <Lock size={18} /> Admin
                      </button>
                    )}
                    <button onClick={() => setIsModalOpen(true)} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 font-semibold shadow-lg shadow-indigo-500/20 transition-all hover:scale-[1.02]">
                      <Plus size={20} /> <span className="hidden sm:inline">Nouvelle réservation</span><span className="sm:hidden">Réserver</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 w-full lg:w-[400px]">
                  <div className="rounded-2xl bg-white/5 border border-white/5 p-5 backdrop-blur-sm flex flex-col justify-between hover:bg-white/10 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Vue</p>
                      <MapPin size={16} className="text-slate-500" />
                    </div>
                    <div>
                      <p className="text-xl font-bold text-white">Panoramique</p>
                      <span className="text-xs text-slate-400">Sur les pistes</span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/5 border border-white/5 p-5 backdrop-blur-sm flex flex-col justify-between hover:bg-white/10 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Accès</p>
                      <User size={16} className="text-slate-500" />
                    </div>
                    <div>
                      <p className="text-xl font-bold text-white">Direct</p>
                      <span className="text-xs text-slate-400">Ski-in / Ski-out</span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/5 border border-white/5 p-5 backdrop-blur-sm flex flex-col justify-between hover:bg-white/10 transition-colors group">
                    <div className="flex justify-between items-start mb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-amber-400 transition-colors">En attente</p>
                      <Clock size={16} className="text-slate-500 group-hover:text-amber-400 transition-colors" />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-white">{pendingCount}</p>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/5 border border-white/5 p-5 backdrop-blur-sm flex flex-col justify-between hover:bg-white/10 transition-colors group">
                    <div className="flex justify-between items-start mb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-emerald-400 transition-colors">Confirmés</p>
                      <Check size={16} className="text-slate-500 group-hover:text-emerald-400 transition-colors" />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-white">{approvedCount}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 pb-20 space-y-12">
          {/* Navigation Calendrier */}
          <div className="flex items-center justify-between p-2">
             <button onClick={() => changeMonth(-1)} className="p-3 rounded-full border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"><ChevronLeft size={24} /></button>
            <div className="text-center">
              <h2 className="text-3xl font-bold text-white capitalize tracking-tight mb-1">{monthNames[currentDate.getMonth()]} <span className="text-slate-500 font-medium">{currentDate.getFullYear()}</span></h2>
            </div>
            <button onClick={() => changeMonth(1)} className="p-3 rounded-full border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"><ChevronRight size={24} /></button>
          </div>

          {/* Calendrier */}
          <div className="bg-slate-900/40 backdrop-blur-md rounded-3xl shadow-2xl border border-white/10 overflow-hidden">
            <div className="grid grid-cols-7 bg-white/5 border-b border-white/10 text-center py-4 text-xs font-bold uppercase tracking-widest text-slate-400">
              <div>Lun</div><div>Mar</div><div>Mer</div><div>Jeu</div><div>Ven</div><div>Sam</div><div>Dim</div>
            </div>
            <div className="grid grid-cols-7">{renderCalendar()}</div>
          </div>

          {/* Liste des demandes */}
          <div className="space-y-6">
            <div className="flex justify-between items-end px-2">
              <div>
                <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                  <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400"><Clock size={20} /></div>
                  Demandes en cours
                </h3>
              </div>
              {!isAdminMode && bookings.length > 0 && <p className="text-xs text-slate-500 font-medium">Gérez vos réservations</p>}
            </div>
            
            {bookings.length === 0 ? (
              <div className="text-center py-16 bg-white/5 rounded-3xl border border-white/5 border-dashed text-slate-500">
                <p className="text-lg">Aucune réservation pour le moment.</p>
                <p className="text-sm mt-2">Soyez le premier à réserver !</p>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {bookings.map(booking => {
                  const canDelete = isAdminMode || (user && user.id === booking.userId);
                  return (
                    <div key={booking.id} className={`group relative overflow-hidden bg-slate-800/40 backdrop-blur-sm p-6 rounded-2xl border transition-all flex flex-col gap-4 ${booking.status === 'rejected' ? 'opacity-60 border-white/5 grayscale-[0.5]' : 'border-white/10 hover:border-white/20 hover:bg-slate-800/60 hover:shadow-xl hover:shadow-black/20'}`}>
                      <div className="flex justify-between items-start relative z-10">
                        <div className="flex items-center gap-3">
                           <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ${booking.status === 'approved' ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : booking.status === 'rejected' ? 'bg-slate-600' : 'bg-gradient-to-br from-amber-500 to-orange-600'}`}>
                             {booking.name.charAt(0).toUpperCase()}
                           </div>
                           <div>
                              <p className={`font-semibold text-white ${booking.status === 'rejected' ? 'line-through text-slate-500' : ''}`}>{booking.name}</p>
                              <p className="text-xs text-slate-400">Ski · Détente</p>
                           </div>
                        </div>
                        <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-1 rounded border ${getCardStatusColor(booking.status)}`}>{getStatusLabel(booking.status)}</span>
                      </div>

                      <div className="relative z-10 py-2 border-t border-white/5 border-b my-1">
                         <div className="flex justify-between text-sm text-slate-300">
                            <span>Du {new Date(booking.startDate).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'})}</span>
                            <span className="text-slate-500">➜</span>
                            <span>Au {new Date(booking.endDate).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'})}</span>
                         </div>
                      </div>

                      <div className="flex items-center justify-between mt-auto relative z-10">
                        <div className="flex gap-2">
                          {isAdminMode && booking.status !== 'approved' && <button onClick={() => updateStatus(booking.id, 'approved')} className="p-2 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg transition-colors" title="Valider"><Check size={18} /></button>}
                          {isAdminMode && booking.status !== 'rejected' && <button onClick={() => updateStatus(booking.id, 'rejected')} className="p-2 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition-colors" title="Refuser"><X size={18} /></button>}

                          {!isAdminMode && !canDelete && booking.status === 'pending' && <span className="text-xs text-amber-400/80 bg-amber-400/10 px-2 py-1 rounded flex items-center gap-1.5"><Clock size={12}/> En attente</span>}
                          {!isAdminMode && booking.status === 'approved' && <span className="text-xs text-emerald-400/80 bg-emerald-400/10 px-2 py-1 rounded flex items-center gap-1.5"><Check size={12}/> Confirmé</span>}
                        </div>
                        {canDelete && (
                          <button onClick={() => handleDeleteClick(booking.id, booking.userId)} className={`p-2 rounded-lg transition-all flex items-center gap-2 ${deleteConfirmId === booking.id ? 'bg-red-500 text-white px-3' : 'text-slate-500 hover:text-red-400 hover:bg-red-500/10'}`}>
                            <Trash2 size={18} /> {deleteConfirmId === booking.id && <span className="text-xs font-bold">Confirmer</span>}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Espace discussion */}
          <section className="bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-[2rem] shadow-2xl p-6 sm:p-8 space-y-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-6">
              <div>
                <h3 className="text-2xl font-bold text-white">Chat Familial</h3>
                <p className="text-slate-400 mt-1">L'espace pour s'organiser et partager.</p>
              </div>
            </div>

            <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10">
              {chatMessages.length === 0 ? (
                <div className="text-center text-slate-500 py-12 bg-white/5 rounded-2xl border border-dashed border-white/10">C'est calme ici... lancez la discussion !</div>
              ) : (
                chatMessages.map((message, idx) => {
                  // Astuce simple pour alterner visuellement (à défaut de vrai user ID)
                  const isAlt = idx % 2 === 0;
                  return (
                    <div key={message.id} className={`flex flex-col ${isAlt ? 'items-start' : 'items-end'}`}>
                      <div className={`max-w-[85%] sm:max-w-[70%] rounded-2xl p-4 shadow-sm ${isAlt ? 'bg-white/10 border border-white/5 rounded-bl-none' : 'bg-indigo-600 text-white rounded-br-none'}`}>
                        <div className="flex items-baseline justify-between gap-4 mb-1">
                           <span className={`font-bold text-sm ${isAlt ? 'text-indigo-300' : 'text-indigo-100'}`}>{message.author}</span>
                           <span className={`text-[10px] opacity-60`}>{new Date(message.createdAt).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className={`text-sm leading-relaxed whitespace-pre-line ${isAlt ? 'text-slate-200' : 'text-white'}`}>{message.content}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendChatMessage} className="bg-white/5 p-2 rounded-2xl border border-white/10 focus-within:bg-white/10 transition-colors flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Votre Prénom"
                value={chatAuthor}
                onChange={(e) => setChatAuthor(e.target.value)}
                required
                className="px-4 py-3 rounded-xl bg-transparent text-white placeholder-slate-500 focus:outline-none sm:w-40 border-b sm:border-b-0 sm:border-r border-white/10"
              />
              <input
                placeholder="Écrivez votre message..."
                value={chatContent}
                onChange={(e) => setChatContent(e.target.value)}
                required
                className="flex-1 px-4 py-3 bg-transparent text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatSubmitting}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-lg disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                {chatSubmitting ? <span className="animate-spin">⌛</span> : <span>Envoyer</span>}
              </button>
            </form>
          </section>
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 transition-all">
          <div className="bg-slate-900 border border-white/10 text-slate-100 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden relative">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 to-sky-500"></div>
            <div className="p-8">
              <h3 className="text-2xl font-bold mb-6 text-white">Planifier un séjour</h3>

              <form onSubmit={handleAddBooking} className="space-y-5">
                {formError && <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm p-4 rounded-xl flex items-start gap-3"><AlertCircle size={20} className="shrink-0" /><div>{formError}</div></div>}

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-400">Pour qui est-ce ?</label>
                  <input type="text" required placeholder="Ex: Famille Martin" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-400">Arrivée</label>
                    <input type="date" required value={newStart} onChange={(e) => setNewStart(e.target.value)} className="w-full px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all [&::-webkit-calendar-picker-indicator]:invert" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-400">Départ</label>
                    <input type="date" required min={newStart} value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className="w-full px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all [&::-webkit-calendar-picker-indicator]:invert" />
                  </div>
                </div>

                <div className="pt-6 flex gap-3">
                  <button type="button" onClick={() => { setIsModalOpen(false); setFormError(null); }} className="flex-1 px-4 py-3 border border-white/10 text-slate-400 rounded-xl hover:bg-white/5 transition-colors font-medium">Annuler</button>
                  <button type="submit" disabled={loading || !!formError} className="flex-1 px-4 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all font-semibold">
                    {loading ? 'Validation...' : 'Confirmer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showAdminLogin && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-white/10 text-slate-100 rounded-3xl shadow-2xl w-full max-w-sm p-8">
            <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3"><div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400"><Lock size={20}/></div> Accès Responsable</h3>
            <form onSubmit={handleAdminLogin} className="space-y-5">
              <div className="space-y-2">
                <input type="password" autoFocus placeholder="Mot de passe" value={adminPasswordInput} onChange={(e) => setAdminPasswordInput(e.target.value)} className="w-full px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white placeholder-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all" />
                <p className="text-xs text-slate-500 px-1">Indice : "admin"</p>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowAdminLogin(false)} className="flex-1 py-3 text-slate-400 border border-white/10 rounded-xl hover:bg-white/5 transition-colors font-medium">Fermer</button>
                <button type="submit" className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow font-semibold transition-all">Déverrouiller</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
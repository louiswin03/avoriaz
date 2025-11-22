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
      case 'approved': return 'bg-green-100 text-green-800 border-green-200';
      case 'rejected': return 'bg-red-50 text-red-400 border-red-100 decoration-slice line-through';
      default: return 'bg-amber-100 text-amber-800 border-amber-200';
    }
  };

  const getCardStatusColor = (status: BookingStatus) => {
    switch (status) {
        case 'approved': return 'bg-green-100 text-green-800 border-green-200';
        case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
        default: return 'bg-amber-100 text-amber-800 border-amber-200';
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

    // Jours vides
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} className="h-24 sm:h-32 bg-slate-50 border border-slate-200"></div>);
    }

    // Jours du mois
    for (let day = 1; day <= daysInMonth; day++) {
      const dayBookings = getBookingsForDay(day);
      days.push(
        <div key={day} className="min-h-[6rem] sm:h-32 border border-slate-200 p-1 sm:p-2 relative hover:bg-slate-50 transition-colors bg-white group">
          <span className="text-sm font-semibold text-slate-500 block mb-1">{day}</span>
          <div className="flex flex-col gap-1 overflow-y-auto max-h-[calc(100%-1.5rem)] scrollbar-thin">
            {dayBookings.map(b => (
              <div key={b.id} className={`text-xs p-1 rounded truncate border ${getStatusColor(b.status)}`} title={b.name}>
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
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.25),_transparent_60%)]" />
      <div className="absolute inset-x-0 bottom-0 h-96 bg-gradient-to-t from-blue-900/50 via-slate-900/30 to-transparent" />
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[length:120px_120px] opacity-20" />
        <div className="absolute -top-10 right-10 w-72 h-72 bg-gradient-to-br from-cyan-500/20 via-transparent to-transparent blur-3xl" />
      </div>

      <div className="relative z-10">
        <header className="px-4 pt-10 pb-6">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border border-white/10 rounded-3xl shadow-[0_20px_45px_rgba(0,0,0,0.45)] overflow-hidden">
              <div className="px-6 sm:px-10 py-8 flex flex-col lg:flex-row gap-8">
                <div className="flex-1 space-y-5">
                  <div className="flex items-center gap-4">
                    <div className="p-3 rounded-2xl bg-gradient-to-br from-sky-400 to-cyan-500 text-white shadow-lg shadow-sky-900/40">
                      <MapPin size={32} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.4em] text-slate-400">{resortName} · Portes du Soleil</p>
                      <h1 className="text-3xl sm:text-4xl font-bold text-white">Planning de l'appartement à avoriaz</h1>
                    </div>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Bonjour à tous, ce site a pour but de gérer le calendrier des reservations d'avoriaz.
                    Il permet de voir rapidement quelles semaines sont disponibles et de valider son sejour au ski. 
                    Le mode admin est réservé à mamie pour qu'elle puisse valider les reservations.
                    Vous trouverez au bas de la page un forum pour échanger entre nous. 
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                    {isAdminMode ? (
                      <button onClick={() => setIsAdminMode(false)} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/60 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-200 shadow-sm">
                        <Unlock size={16} /> Responsable activé
                      </button>
                    ) : (
                      <button onClick={() => setShowAdminLogin(true)} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 shadow-sm hover:text-white/90">
                        <Lock size={16} /> Admin
                      </button>
                    )}
                    <button onClick={() => setIsModalOpen(true)} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-600 px-6 py-3 text-white font-semibold shadow-xl shadow-cyan-500/40 transition-all hover:translate-y-0.5">
                      <Plus size={20} /> <span className="hidden sm:inline">Nouvelle demande</span><span className="sm:hidden">Demander</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 w-full lg:w-[360px]">
                  <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 p-4 shadow-inner flex flex-col gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Vue panoramique</p>
                    <p className="text-2xl font-bold text-white">Massif d'Avoriaz</p>
                    <span className="text-xs text-slate-400">Chalet familial perché</span>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 p-4 shadow-inner flex flex-col gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Accès</p>
                    <p className="text-2xl font-bold text-white">Ski-in / Ski-out</p>
                    <span className="text-xs text-slate-400">Pistes à la porte</span>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 p-4 shadow-inner flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      <Clock size={16} className="text-amber-400" /> En attente
                    </div>
                    <p className="text-2xl font-bold text-white">{pendingCount}</p>
                    <span className="text-xs text-slate-400">Demandes à valider</span>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 p-4 shadow-inner flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      <Check size={16} className="text-emerald-400" /> Confirmées
                    </div>
                    <p className="text-2xl font-bold text-white">{approvedCount}</p>
                    <span className="text-xs text-slate-400">Séjours validés</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 pb-16 space-y-10">
          {/* Navigation Calendrier */}
          <div className="flex items-center justify-between bg-gradient-to-br from-slate-900 to-slate-800 border border-white/10 p-5 rounded-2xl shadow-2xl">
            <button onClick={() => changeMonth(-1)} className="p-2.5 rounded-full border border-white/10 text-slate-200 hover:bg-white/5"><ChevronLeft size={22} /></button>
            <div className="text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Calendrier</p>
              <h2 className="text-2xl font-bold text-white capitalize">{monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}</h2>
            </div>
            <button onClick={() => changeMonth(1)} className="p-2.5 rounded-full border border-white/10 text-slate-200 hover:bg-white/5"><ChevronRight size={22} /></button>
          </div>

          {/* Calendrier */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-3xl shadow-2xl border border-white/10 overflow-hidden">
            <div className="grid grid-cols-7 bg-gradient-to-r from-blue-900/60 to-slate-900/60 border-b border-white/10 text-center py-3 text-xs font-semibold uppercase tracking-widest text-slate-300">
              <div>Lun</div><div>Mar</div><div>Mer</div><div>Jeu</div><div>Ven</div><div>Sam</div><div>Dim</div>
            </div>
            <div className="grid grid-cols-7">{renderCalendar()}</div>
          </div>

          {/* Liste des demandes */}
          <div className="space-y-4">
            <div className="flex justify-between items-end">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Demandes</p>
                <h3 className="text-xl font-bold text-white flex items-center gap-2"><Clock size={20} className="text-sky-400" /> Toutes les demandes</h3>
              </div>
              {!isAdminMode && bookings.length > 0 && <p className="text-xs text-slate-400 italic">Vous pouvez annuler vos propres demandes</p>}
            </div>
            
            {bookings.length === 0 ? (
              <div className="text-center py-12 bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl border border-white/10 text-slate-400 shadow-inner">Aucune réservation pour le moment.</div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {bookings.map(booking => {
                  const canDelete = isAdminMode || (user && user.id === booking.userId);
                  return (
                    <div key={booking.id} className={`relative overflow-hidden bg-gradient-to-br from-slate-900 to-slate-800 p-5 rounded-2xl shadow-2xl border transition-all flex flex-col gap-3 ${booking.status === 'rejected' ? 'opacity-80 border-white/10' : 'border-white/15 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(0,0,0,0.5)]'}`}>
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent opacity-0 hover:opacity-40 transition-opacity" />
                      <span className={`pointer-events-none absolute left-0 top-3 h-12 w-1 rounded-full ${booking.status === 'approved' ? 'bg-emerald-400' : booking.status === 'rejected' ? 'bg-rose-400' : 'bg-amber-400'}`} />
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2 font-bold text-white">
                          <User size={18} className="text-slate-400" />
                          <span className={booking.status === 'rejected' ? 'line-through text-slate-500' : ''}>{booking.name}</span>
                        </div>
                        <span className={`text-xs px-2 py-1 rounded-full border font-medium ${getCardStatusColor(booking.status)}`}>{getStatusLabel(booking.status)}</span>
                      </div>
                      <div className="text-sm text-slate-300">
                        Du <span className="font-semibold text-white">{new Date(booking.startDate).toLocaleDateString('fr-FR')}</span>
                        {' '}au <span className="font-semibold text-white">{new Date(booking.endDate).toLocaleDateString('fr-FR')}</span>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-white/10 mt-auto">
                        <div className="flex gap-2">
                          {isAdminMode && booking.status !== 'approved' && <button onClick={() => updateStatus(booking.id, 'approved')} className="p-1.5 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 rounded-lg" title="Valider"><Check size={18} /></button>}
                          {isAdminMode && booking.status !== 'rejected' && <button onClick={() => updateStatus(booking.id, 'rejected')} className="p-1.5 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25 rounded-lg" title="Refuser"><X size={18} /></button>}

                          {!isAdminMode && !canDelete && booking.status === 'pending' && <span className="text-xs text-slate-400 flex items-center gap-1"><Clock size={12}/> En attente</span>}
                          {!isAdminMode && booking.status === 'approved' && <span className="text-xs text-emerald-400 flex items-center gap-1"><Check size={12}/> Confirmé</span>}
                        </div>
                        {canDelete && (
                          <button onClick={() => handleDeleteClick(booking.id, booking.userId)} className={`p-1.5 rounded-lg transition-all flex items-center gap-1 ${deleteConfirmId === booking.id ? 'bg-red-500 text-white px-2' : 'text-slate-400 hover:text-red-400 hover:bg-red-500/10'}`}>
                            <Trash2 size={18} /> {deleteConfirmId === booking.id && <span className="text-xs font-bold">Sûr ?</span>}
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
          <section className="bg-gradient-to-br from-slate-900 to-slate-800 border border-white/10 rounded-3xl shadow-2xl p-6 space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Forum</p>
                <h3 className="text-xl font-bold text-white">Chat familial</h3>
                <p className="text-sm text-slate-400">Messagerie pour s'organiser entre nous. Précisez votre prénom quand vous envoyez un message</p>
              </div>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
              {chatMessages.length === 0 ? (
                <div className="text-center text-slate-400 py-8">Pas encore de messages.</div>
              ) : (
                chatMessages.map(message => (
                  <div key={message.id} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-white font-semibold">{message.author}</span>
                      <span className="text-xs text-slate-400">{new Date(message.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </div>
                    <p className="text-slate-200 whitespace-pre-line">{message.content}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendChatMessage} className="grid gap-3 md:grid-cols-[200px_1fr_auto]">
              <input
                type="text"
                placeholder="Prénom"
                value={chatAuthor}
                onChange={(e) => setChatAuthor(e.target.value)}
                required
                className="px-4 py-2 rounded-2xl bg-white text-slate-800 border border-white/30 focus:ring-2 focus:ring-sky-300 outline-none"
              />
              <textarea
                placeholder="Message..."
                value={chatContent}
                onChange={(e) => setChatContent(e.target.value)}
                required
                rows={2}
                className="px-4 py-2 rounded-2xl bg-white text-slate-800 border border-white/30 focus:ring-2 focus:ring-sky-300 outline-none"
              />
              <button
                type="submit"
                disabled={chatSubmitting}
                className="px-5 py-2 rounded-2xl bg-gradient-to-r from-sky-400 via-cyan-500 to-blue-600 text-white font-semibold shadow-lg disabled:opacity-60"
              >
                {chatSubmitting ? 'Envoi...' : 'Envoyer'}
              </button>
            </form>
          </section>
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white/95 text-slate-800 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-sky-500 to-blue-600 p-6 text-white"><h3 className="text-xl font-bold">Planifier un séjour</h3></div>
            <form onSubmit={handleAddBooking} className="p-6 space-y-4">
              {formError && <div className="bg-red-50 border border-red-200 text-red-600 text-sm p-3 rounded-lg flex items-start gap-2"><AlertCircle size={18} /><div>{formError}</div></div>}
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">C'est pour qui ?</label>
                <input type="text" required placeholder="Ex: Tonton Michel" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-2 border border-slate-200 rounded-xl bg-white/70 text-slate-800 focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-600 mb-1">Arrivée</label>
                  <input type="date" required value={newStart} onChange={(e) => setNewStart(e.target.value)} className="w-full px-4 py-2 border border-slate-200 rounded-xl bg-white/70 text-slate-800 focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-600 mb-1">Départ</label>
                  <input type="date" required min={newStart} value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className="w-full px-4 py-2 border border-slate-200 rounded-xl bg-white/70 text-slate-800 focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none" />
                </div>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => { setIsModalOpen(false); setFormError(null); }} className="flex-1 px-4 py-2 border border-slate-200 text-slate-600 rounded-xl bg-white/60">Annuler</button>
                <button type="submit" disabled={loading || !!formError} className="flex-1 px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-xl shadow-lg disabled:opacity-50">{loading ? 'Envoi...' : 'Envoyer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAdminLogin && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white/95 text-slate-800 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-xs p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Lock size={20} className="text-sky-500"/> Accès Responsable</h3>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <input type="password" autoFocus placeholder="Mot de passe..." value={adminPasswordInput} onChange={(e) => setAdminPasswordInput(e.target.value)} className="w-full px-4 py-2 border border-slate-200 rounded-xl bg-white/70 text-slate-800 focus:border-sky-400 focus:ring-2 focus:ring-sky-100 outline-none" />
                <p className="text-xs text-slate-500 mt-1">Indice : "admin"</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowAdminLogin(false)} className="flex-1 py-2 text-slate-600 border border-slate-200 rounded-xl bg-white/60">Annuler</button>
                <button type="submit" className="flex-1 py-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white rounded-xl shadow">Déverrouiller</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
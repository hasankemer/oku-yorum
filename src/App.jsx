import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  increment,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import {
  BookOpen,
  School,
  Users,
  BarChart3,
  KeyRound,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Search,
  Download,
  Printer,
  Star,
  Flame,
  Award,
  CheckCircle2,
  Clock,
  UserCheck,
  GraduationCap,
  AlertTriangle,
  X,
  HeartHandshake,
  DatabaseBackup,
  Upload,
  Sparkles,
  Info,
  Trophy,
  CalendarRange,
} from "lucide-react";

const COLS = {
  SCHOOLS: "schools",
  USERS: "users",
  READINGS: "readings",
  LOGIN_LOGS: "login_logs",
};

const ROLE_LABELS = {
  admin: "Sistem Yöneticisi (Admin)",
  school_admin: "Okul Yöneticisi",
  teacher: "Görevli Öğretmen",
  student: "Öğrenci",
};

const ROLE_BADGES = {
  admin: "bg-purple-100 text-purple-800 border-purple-200",
  school_admin: "bg-blue-100 text-blue-800 border-blue-200",
  teacher: "bg-emerald-100 text-emerald-800 border-emerald-200",
  student: "bg-amber-100 text-amber-800 border-amber-200",
};

const COMPANION_OPTIONS = [
  "Kendi Kendime",
  "Ailem / Yakınım (Büyükler, Teyze, Dayı, Kardeş vb.)",
  "Öğretmenim / Arkadaşımla",
];

function isFamilyCompanion(companionType) {
  return companionType === COMPANION_OPTIONS[1];
}

const MONTHS_TR = [
  { code: "01", label: "Ocak" },
  { code: "02", label: "Şubat" },
  { code: "03", label: "Mart" },
  { code: "04", label: "Nisan" },
  { code: "05", label: "Mayıs" },
  { code: "06", label: "Haziran" },
  { code: "07", label: "Temmuz" },
  { code: "08", label: "Ağustos" },
  { code: "09", label: "Eylül" },
  { code: "10", label: "Ekim" },
  { code: "11", label: "Kasım" },
  { code: "12", label: "Aralık" },
];

function formatDateTime(iso) {
  if (!iso) return "Henüz girmedi";
  try {
    return new Date(iso).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatDateOnly(iso) {
  if (!iso) return "-";
  return iso.slice(0, 10);
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getReadingDateStr(r) {
  return formatDateOnly(r?.date || r?.createdAt);
}

function filterReadingsByPeriod(list, { year = "all", month = "all" } = {}) {
  const arr = Array.isArray(list) ? list : [];
  return arr.filter((r) => {
    const dStr = getReadingDateStr(r);
    if (!dStr || dStr === "-") return false;
    const [rYear, rMonth] = dStr.split("-");
    if (year && year !== "all" && rYear !== String(year)) return false;
    if (month && month !== "all" && rMonth !== String(month).padStart(2, "0")) {
      return false;
    }
    return true;
  });
}

function calculateStreak(userReadings) {
  if (!userReadings || userReadings.length === 0) return 0;
  const uniqueDates = Array.from(
    new Set(userReadings.map((r) => formatDateOnly(r.date || r.createdAt)))
  ).sort((a, b) => (a > b ? -1 : 1));

  if (uniqueDates.length === 0) return 0;
  let streak = 1;
  for (let i = 0; i < uniqueDates.length - 1; i++) {
    const d1 = new Date(uniqueDates[i] + "T00:00:00");
    const d2 = new Date(uniqueDates[i + 1] + "T00:00:00");
    const diffDays = Math.round((d1 - d2) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

function calculateBestStreak(userReadings) {
  if (!userReadings || userReadings.length === 0) return 0;
  const uniqueDates = Array.from(
    new Set(userReadings.map((r) => formatDateOnly(r.date || r.createdAt)))
  ).sort((a, b) => (a > b ? 1 : -1));

  if (uniqueDates.length === 0) return 0;
  let best = 1;
  let current = 1;

  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = new Date(uniqueDates[i - 1] + "T00:00:00");
    const curr = new Date(uniqueDates[i] + "T00:00:00");
    const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

function getFamilyEntriesFromReading(r) {
  if (Array.isArray(r.familyEntries) && r.familyEntries.length > 0) {
    return r.familyEntries.filter(
      (f) =>
        (f.relation || "").trim() ||
        (f.bookTitle || "").trim() ||
        (Number(f.pagesRead) || 0) > 0 ||
        (f.note || "").trim()
    );
  }
  if (
    r.familyMemberRead ||
    (r.familyMemberRelation || "").trim() ||
    (r.familyBookTitle || "").trim() ||
    (Number(r.familyPagesRead) || 0) > 0 ||
    (r.familyNote || "").trim()
  ) {
    return [
      {
        relation: (r.familyMemberRelation || "Aile Yakını").trim(),
        bookTitle: (r.familyBookTitle || "").trim(),
        pagesRead: Number(r.familyPagesRead) || 0,
        note: (r.familyNote || "").trim(),
      },
    ];
  }
  return [];
}

function calculateScoreBreakdown(
  userReadings,
  { year = "all", month = "all" } = {}
) {
  const allList = Array.isArray(userReadings) ? userReadings : [];
  const list = filterReadingsByPeriod(allList, { year, month });

  const childPages = list.reduce(
    (s, r) => s + (Number(r.pagesReadToday) || 0),
    0
  );
  const uniqueDaysCount = new Set(
    list.map((r) => formatDateOnly(r.date || r.createdAt))
  ).size;
  const dailyBonus = uniqueDaysCount * 10;

  const bookMap = {};
  for (const r of list) {
    const key = `${(r.bookTitle || "").trim().toLowerCase()}__${(r.author || "")
      .trim()
      .toLowerCase()}`;
    if (!bookMap[key]) {
      bookMap[key] = {
        totalPages: Number(r.totalPages) || 0,
        readPages: 0,
        isCompleted: false,
      };
    }
    bookMap[key].readPages += Number(r.pagesReadToday) || 0;
    if (Number(r.totalPages) > bookMap[key].totalPages) {
      bookMap[key].totalPages = Number(r.totalPages);
    }
    if (r.isCompleted || bookMap[key].readPages >= bookMap[key].totalPages) {
      bookMap[key].isCompleted = true;
    }
  }
  const completedBooksCount = Object.values(bookMap).filter(
    (b) => b.isCompleted
  ).length;
  const completionBonus = completedBooksCount * 30;

  const streak = calculateStreak(list);
  let streakBonus = 0;
  if (streak >= 14) {
    streakBonus = 50 + Math.floor((streak - 14) / 7) * 50;
  } else if (streak >= 7) {
    streakBonus = 40;
  } else if (streak >= 3) {
    streakBonus = 15;
  }

  const childScore = childPages + dailyBonus + completionBonus + streakBonus;

  const allFamilyEntries = list.flatMap((r) => getFamilyEntriesFromReading(r));
  const familyPages = allFamilyEntries.reduce(
    (s, f) => s + (Number(f.pagesRead) || 0),
    0
  );
  const uniqueFamilyMembers = new Set(
    allFamilyEntries
      .map((f) => (f.relation || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const cappedMemberCount = Math.min(uniqueFamilyMembers.size, 3);
  const familyMemberBonus = cappedMemberCount * 10;
  const familyPagePoints = Math.floor(familyPages / 4);
  const rawFamilyScore = familyPagePoints + familyMemberBonus;

  const familyCap = Math.floor(childScore * 0.3);
  const familyScore = Math.min(rawFamilyScore, familyCap);
  const totalScore = childScore + familyScore;

  return {
    childPages,
    uniqueDaysCount,
    dailyBonus,
    completedBooksCount,
    completionBonus,
    streak,
    streakBonus,
    childScore,
    familyPages,
    familyMemberCount: uniqueFamilyMembers.size,
    cappedMemberCount,
    familyPagePoints,
    familyMemberBonus,
    rawFamilyScore,
    familyCap,
    familyScore,
    totalScore,
  };
}

function getStudentBadges(pages, completedBooksCount, streak) {
  return [
    {
      id: "first_page",
      title: "İlk Sayfa",
      desc: "İlk okuma kaydını gir",
      earned: pages > 0,
    },
    {
      id: "streak_3",
      title: "3 Günlük Seri",
      desc: "3 gün üst üste oku",
      earned: streak >= 3,
    },
    {
      id: "streak_7",
      title: "Alev Serisi",
      desc: "7 gün üst üste oku",
      earned: streak >= 7,
    },
    {
      id: "book_1",
      title: "İlk Kitap",
      desc: "1 kitabı tamamla",
      earned: completedBooksCount >= 1,
    },
    {
      id: "pages_250",
      title: "Sayfa Avcısı",
      desc: "250 sayfaya ulaş",
      earned: pages >= 250,
    },
    {
      id: "pages_1000",
      title: "Okuma Ustası",
      desc: "1000 sayfaya ulaş",
      earned: pages >= 1000,
    },
  ];
}

function getMotivationFeedback({
  myPages,
  completedBooksCount,
  streak,
  bestStreak,
  rank,
  classSize,
  gapToLeader,
  readToday,
}) {
  const notes = [];

  if (streak > 0 && !readToday) {
    notes.push(
      `${streak} günlük okuma serin var — desteklenmeli! Bugün birkaç sayfa okuyarak zinciri kırılmaktan kurtarabilirsin.`
    );
  } else if (streak > 0 && readToday) {
    notes.push(
      `${streak} günlük serin gayet güzel ilerliyor; bu ivme desteklenmeli, yarın da kısa bir okumayla sürdür!`
    );
  } else if (!readToday) {
    notes.push(
      "Bugün henüz okuma girilmedi; birkaç sayfalık kısa bir başlangıçla yeni bir seri başlatabilirsin."
    );
  } else {
    notes.push("Bugünkü okuman kaydedildi; ilk seri günün hayırlı olsun!");
  }

  if (bestStreak >= 2) {
    notes.push(
      bestStreak > streak
        ? `En uzun serin ${bestStreak} gündü; şu an ${streak} gündesin, rekor için desteklenmeli!`
        : `Şu anki ${streak} günlük serin aynı zamanda en iyi serin — korumak için küçük bir adım yeter.`
    );
  }

  if (rank === 1 && classSize > 1) {
    notes.push(
      "Sınıfında sayfa sayısında ilk sıradaki yerin güzel; düzenli okuman desteklenmeli."
    );
  } else if (rank > 1 && gapToLeader > 0) {
    notes.push(
      `Sınıf birincisiyle aranda ${gapToLeader} sayfa fark var; her gün eklenen sayfalar farkı eritir.`
    );
  }

  const nextMilestone = [100, 250, 500, 1000, 2000].find((m) => myPages < m);
  if (nextMilestone) {
    notes.push(
      `${nextMilestone} sayfa hedefine ${nextMilestone - myPages} sayfa kaldı.`
    );
  }

  if (completedBooksCount === 0 && myPages >= 50) {
    notes.push(
      "Sayfa birikimin güzel; ilk kitabını bitirdiğinde yıldız ve yorum bırakmayı unutma."
    );
  }

  return notes;
}

function downloadCsv(filename, rows) {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(";"),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = String(row[h] ?? "").replace(/"/g, '""');
          return `"${val}"`;
        })
        .join(";")
    ),
  ].join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadJson(filename, data) {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [schools, setSchools] = useState([]);
  const [users, setUsers] = useState([]);
  const [readings, setReadings] = useState([]);
  const [loginLogs, setLoginLogs] = useState([]);
  const [dbReady, setDbReady] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");

  // Giriş formu
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Ortak mesaj
  const [toast, setToast] = useState(null);

  // Parola değiştirme modalı
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdError, setPwdError] = useState("");

  // Silme onay modalı
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Admin: Okul + Müdür ekleme/düzenleme
  const [schoolForm, setSchoolForm] = useState({
    id: null,
    name: "",
    city: "",
    district: "",
    isActive: true,
    principalId: null,
    principalName: "",
    principalUsername: "",
    principalPassword: "123",
  });

  // Okul Yöneticisi: Öğretmen ekleme/düzenleme
  const [teacherForm, setTeacherForm] = useState({
    id: null,
    fullName: "",
    username: "",
    password: "123",
    branch: "6-A",
    isActive: true,
  });

  // Öğretmen: Öğrenci ekleme/düzenleme
  const [studentForm, setStudentForm] = useState({
    id: null,
    fullName: "",
    username: "",
    password: "123",
    branch: "",
    isActive: true,
  });

  // Öğretmen filtreleri
  const [teacherSearch, setTeacherSearch] = useState("");
  const [studentFilter, setStudentFilter] = useState("all");
  const [sharingFilter, setSharingFilter] = useState("all");

  // Öğrenci okuma formu + çoklu aile bireyi okuma listesi
  const [readingForm, setReadingForm] = useState({
    id: null,
    bookTitle: "",
    author: "",
    totalPages: "",
    pagesReadToday: "",
    date: getTodayStr(),
    companionType: COMPANION_OPTIONS[0],
    familyEntries: [
      { relation: "", bookTitle: "", pagesRead: "", note: "" },
    ],
    rating: 5,
    comment: "",
  });

  // Rapor dönemi: Genel ("all"), Yıl ("2026" vb.), Ay ("01".."12")
  const [reportScope, setReportScope] = useState("general");
  const [selectedYear, setSelectedYear] = useState(() =>
    String(new Date().getFullYear())
  );
  const [selectedMonth, setSelectedMonth] = useState(() =>
    String(new Date().getMonth() + 1).padStart(2, "0")
  );

  // Yedekle / Geri Yükle durumu
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    let unsubSchools = () => {};
    let unsubUsers = () => {};
    let unsubReadings = () => {};
    let unsubLogs = () => {};

    async function init() {
      try {
        const qAdmin = query(
          collection(db, COLS.USERS),
          where("username", "==", "admin")
        );
        const snap = await getDocs(qAdmin);
        if (snap.empty) {
          await addDoc(collection(db, COLS.USERS), {
            fullName: "Sistem Yöneticisi",
            username: "admin",
            password: "123",
            role: "admin",
            schoolId: null,
            branch: "",
            isActive: true,
            loginCount: 0,
            lastLoginAt: null,
            mustChangePassword: false,
            createdAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error("Admin kontrol hatası:", err);
      }

      unsubSchools = onSnapshot(collection(db, COLS.SCHOOLS), (snap) => {
        setSchools(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });

      unsubUsers = onSnapshot(collection(db, COLS.USERS), (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setUsers(list);
        setCurrentUser((prev) => {
          if (!prev) return null;
          const updated = list.find((u) => u.id === prev.id);
          return updated ? { ...prev, ...updated } : prev;
        });
      });

      unsubReadings = onSnapshot(collection(db, COLS.READINGS), (snap) => {
        setReadings(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });

      unsubLogs = onSnapshot(collection(db, COLS.LOGIN_LOGS), (snap) => {
        setLoginLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      });

      setDbReady(true);
    }

    init();

    return () => {
      unsubSchools();
      unsubUsers();
      unsubReadings();
      unsubLogs();
    };
  }, []);

  useEffect(() => {
    if (currentUser?.role === "teacher" && !studentForm.id) {
      setStudentForm((prev) => ({
        ...prev,
        branch: prev.branch || currentUser.branch || "6-A",
      }));
    }
  }, [currentUser]);

  const availableYears = useMemo(() => {
    const years = new Set([String(new Date().getFullYear())]);
    for (const r of readings) {
      const d = getReadingDateStr(r);
      const y = d?.split("-")?.[0];
      if (y && /^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => (a > b ? -1 : 1));
  }, [readings]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    try {
      const cleanUser = loginUsername.trim().toLowerCase();
      const cleanPass = loginPassword;

      const usersRef = collection(db, COLS.USERS);
      let snap = await getDocs(usersRef);

      if (snap.empty) {
        await addDoc(usersRef, {
          fullName: "Sistem Yöneticisi",
          username: "admin",
          password: "123",
          role: "admin",
          schoolId: null,
          branch: "",
          isActive: true,
          loginCount: 0,
          lastLoginAt: null,
          mustChangePassword: false,
          createdAt: new Date().toISOString(),
        });
        snap = await getDocs(usersRef);
      }

      const freshUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const found = freshUsers.find(
        (u) =>
          (u.username || "").trim().toLowerCase() === cleanUser &&
          String(u.password) === String(cleanPass)
      );

      if (!found) {
        setLoginError("Kullanıcı adı veya parola hatalı.");
        setLoginLoading(false);
        return;
      }

      if (found.isActive === false) {
        setLoginError("Bu hesap pasif durumdadır. Yöneticinizle görüşün.");
        setLoginLoading(false);
        return;
      }

      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, COLS.USERS, found.id), {
        loginCount: increment(1),
        lastLoginAt: nowIso,
      });

      await addDoc(collection(db, COLS.LOGIN_LOGS), {
        userId: found.id,
        username: found.username,
        fullName: found.fullName,
        role: found.role,
        schoolId: found.schoolId || null,
        branch: found.branch || "",
        loggedAt: nowIso,
      });

      const loggedUser = {
        ...found,
        loginCount: (found.loginCount || 0) + 1,
        lastLoginAt: nowIso,
      };

      setUsers(freshUsers);
      setCurrentUser(loggedUser);
      setActiveTab("dashboard");
      setLoginUsername("");
      setLoginPassword("");

      if (found.mustChangePassword) {
        setOldPwd(found.password);
        setNewPwd("");
        setConfirmPwd("");
        setPwdError("");
        setPwdModalOpen(true);
      } else {
        showToast(`Hoş geldiniz, ${found.fullName}!`);
      }
    } catch (err) {
      setLoginError("Giriş sırasında bir hata oluştu: " + err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setPwdModalOpen(false);
    setDeleteConfirm(null);
    setRestoreConfirm(null);
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdError("");
    if (!currentUser) return;

    if (!currentUser.mustChangePassword && oldPwd !== currentUser.password) {
      setPwdError("Mevcut parolanız hatalı.");
      return;
    }
    if (newPwd.trim().length < 3) {
      setPwdError("Yeni parola en az 3 karakter olmalıdır.");
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError("Yeni parolalar eşleşmiyor.");
      return;
    }

    try {
      await updateDoc(doc(db, COLS.USERS, currentUser.id), {
        password: newPwd.trim(),
        mustChangePassword: false,
      });
      setPwdModalOpen(false);
      setOldPwd("");
      setNewPwd("");
      setConfirmPwd("");
      showToast("Parolanız başarıyla güncellendi.");
    } catch (err) {
      setPwdError("Parola güncellenemedi: " + err.message);
    }
  };

  const handleSaveSchool = async (e) => {
    e.preventDefault();
    if (
      !schoolForm.name.trim() ||
      !schoolForm.principalName.trim() ||
      !schoolForm.principalUsername.trim()
    ) {
      showToast("Okul adı, müdür adı ve kullanıcı adı zorunludur.", "error");
      return;
    }

    try {
      const cleanPrincipalUser = schoolForm.principalUsername
        .trim()
        .toLowerCase();
      const duplicateUser = users.find(
        (u) =>
          (u.username || "").toLowerCase() === cleanPrincipalUser &&
          u.id !== schoolForm.principalId
      );
      if (duplicateUser) {
        showToast("Bu kullanıcı adı zaten kullanımda.", "error");
        return;
      }

      if (schoolForm.id) {
        await updateDoc(doc(db, COLS.SCHOOLS, schoolForm.id), {
          name: schoolForm.name.trim(),
          city: schoolForm.city.trim(),
          district: schoolForm.district.trim(),
          isActive: schoolForm.isActive,
        });

        if (schoolForm.principalId) {
          const pUpdate = {
            fullName: schoolForm.principalName.trim(),
            username: cleanPrincipalUser,
            isActive: schoolForm.isActive,
          };
          if (schoolForm.principalPassword?.trim()) {
            pUpdate.password = schoolForm.principalPassword.trim();
          }
          await updateDoc(doc(db, COLS.USERS, schoolForm.principalId), pUpdate);
        }
        showToast("Okul ve müdür bilgileri güncellendi.");
      } else {
        const schoolRef = await addDoc(collection(db, COLS.SCHOOLS), {
          name: schoolForm.name.trim(),
          city: schoolForm.city.trim(),
          district: schoolForm.district.trim(),
          isActive: schoolForm.isActive,
          createdAt: new Date().toISOString(),
        });

        await addDoc(collection(db, COLS.USERS), {
          fullName: schoolForm.principalName.trim(),
          username: cleanPrincipalUser,
          password: (schoolForm.principalPassword || "123").trim(),
          role: "school_admin",
          schoolId: schoolRef.id,
          branch: "",
          isActive: schoolForm.isActive,
          loginCount: 0,
          lastLoginAt: null,
          mustChangePassword: true,
          createdAt: new Date().toISOString(),
        });
        showToast("Yeni okul ve okul yöneticisi hesabı eklendi.");
      }

      setSchoolForm({
        id: null,
        name: "",
        city: "",
        district: "",
        isActive: true,
        principalId: null,
        principalName: "",
        principalUsername: "",
        principalPassword: "123",
      });
    } catch (err) {
      showToast("Kayıt hatası: " + err.message, "error");
    }
  };

  const startEditSchool = (school) => {
    const principal = users.find(
      (u) => u.schoolId === school.id && u.role === "school_admin"
    );
    setSchoolForm({
      id: school.id,
      name: school.name || "",
      city: school.city || "",
      district: school.district || "",
      isActive: school.isActive !== false,
      principalId: principal ? principal.id : null,
      principalName: principal ? principal.fullName : "",
      principalUsername: principal ? principal.username : "",
      principalPassword: "",
    });
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    if (!currentUser?.schoolId) return;
    if (!teacherForm.fullName.trim() || !teacherForm.username.trim()) {
      showToast("Öğretmen adı ve kullanıcı adı zorunludur.", "error");
      return;
    }

    const cleanUsername = teacherForm.username.trim().toLowerCase();
    const exists = users.find(
      (u) =>
        (u.username || "").toLowerCase() === cleanUsername &&
        u.id !== teacherForm.id
    );
    if (exists) {
      showToast("Bu kullanıcı adı başka bir kullanıcıda kayıtlı.", "error");
      return;
    }

    try {
      if (teacherForm.id) {
        const payload = {
          fullName: teacherForm.fullName.trim(),
          username: cleanUsername,
          branch: teacherForm.branch.trim() || "6-A",
          isActive: teacherForm.isActive,
        };
        if (teacherForm.password?.trim()) {
          payload.password = teacherForm.password.trim();
        }
        await updateDoc(doc(db, COLS.USERS, teacherForm.id), payload);
        showToast("Öğretmen bilgileri güncellendi.");
      } else {
        await addDoc(collection(db, COLS.USERS), {
          fullName: teacherForm.fullName.trim(),
          username: cleanUsername,
          password: (teacherForm.password || "123").trim(),
          role: "teacher",
          schoolId: currentUser.schoolId,
          branch: teacherForm.branch.trim() || "6-A",
          isActive: teacherForm.isActive,
          loginCount: 0,
          lastLoginAt: null,
          mustChangePassword: true,
          createdAt: new Date().toISOString(),
        });
        showToast("Görevli öğretmen eklendi.");
      }

      setTeacherForm({
        id: null,
        fullName: "",
        username: "",
        password: "123",
        branch: "6-A",
        isActive: true,
      });
    } catch (err) {
      showToast("Öğretmen kaydedilemedi: " + err.message, "error");
    }
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (!currentUser?.schoolId) return;
    if (!studentForm.fullName.trim() || !studentForm.username.trim()) {
      showToast("Öğrenci adı ve kullanıcı adı zorunludur.", "error");
      return;
    }

    const cleanUsername = studentForm.username.trim().toLowerCase();
    const exists = users.find(
      (u) =>
        (u.username || "").toLowerCase() === cleanUsername &&
        u.id !== studentForm.id
    );
    if (exists) {
      showToast("Bu kullanıcı adı zaten kullanılıyor.", "error");
      return;
    }

    try {
      if (studentForm.id) {
        const payload = {
          fullName: studentForm.fullName.trim(),
          username: cleanUsername,
          branch: studentForm.branch.trim() || currentUser.branch || "6-A",
          isActive: studentForm.isActive,
        };
        if (studentForm.password?.trim()) {
          payload.password = studentForm.password.trim();
        }
        await updateDoc(doc(db, COLS.USERS, studentForm.id), payload);
        showToast("Öğrenci bilgileri güncellendi.");
      } else {
        await addDoc(collection(db, COLS.USERS), {
          fullName: studentForm.fullName.trim(),
          username: cleanUsername,
          password: (studentForm.password || "123").trim(),
          role: "student",
          schoolId: currentUser.schoolId,
          teacherId: currentUser.id,
          branch: studentForm.branch.trim() || currentUser.branch || "6-A",
          isActive: studentForm.isActive,
          loginCount: 0,
          lastLoginAt: null,
          mustChangePassword: true,
          createdAt: new Date().toISOString(),
        });
        showToast("Öğrenci sınıfa eklendi.");
      }

      setStudentForm({
        id: null,
        fullName: "",
        username: "",
        password: "123",
        branch: currentUser.branch || "6-A",
        isActive: true,
      });
    } catch (err) {
      showToast("Öğrenci kaydedilemedi: " + err.message, "error");
    }
  };

  const myReadings = useMemo(() => {
    if (!currentUser || currentUser.role !== "student") return [];
    return readings
      .filter((r) => r.studentId === currentUser.id)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }, [readings, currentUser]);

  const myGeneralScore = useMemo(
    () => calculateScoreBreakdown(myReadings),
    [myReadings]
  );

  const activeBookInfo = useMemo(() => {
    if (myReadings.length === 0) return null;
    const byBook = {};
    for (const r of myReadings) {
      const key = `${(r.bookTitle || "").trim().toLowerCase()}__${(r.author || "")
        .trim()
        .toLowerCase()}`;
      if (!byBook[key]) {
        byBook[key] = {
          bookTitle: r.bookTitle,
          author: r.author,
          totalPages: Number(r.totalPages) || 0,
          readSoFar: 0,
          lastDate: r.date || formatDateOnly(r.createdAt),
        };
      }
      byBook[key].readSoFar += Number(r.pagesReadToday) || 0;
      if (Number(r.totalPages) > byBook[key].totalPages) {
        byBook[key].totalPages = Number(r.totalPages);
      }
    }
    const unfinished = Object.values(byBook).find(
      (b) => b.totalPages > 0 && b.readSoFar < b.totalPages
    );
    return unfinished || null;
  }, [myReadings]);

  const previousPagesRead = useMemo(() => {
    if (!currentUser || currentUser.role !== "student") return 0;
    const targetBook = readingForm.bookTitle.trim().toLowerCase();
    if (!targetBook) return 0;
    return readings
      .filter(
        (r) =>
          r.studentId === currentUser.id &&
          r.id !== readingForm.id &&
          (r.bookTitle || "").trim().toLowerCase() === targetBook
      )
      .reduce((sum, r) => sum + (Number(r.pagesReadToday) || 0), 0);
  }, [readings, currentUser, readingForm.id, readingForm.bookTitle]);

  const totalBookPages = Number(readingForm.totalPages) || 0;
  const todayPagesInput = Number(readingForm.pagesReadToday) || 0;
  const remainingBookPages =
    totalBookPages > 0 ? Math.max(totalBookPages - previousPagesRead, 0) : 0;
  const willCompleteBook =
    totalBookPages > 0 &&
    todayPagesInput > 0 &&
    previousPagesRead + todayPagesInput >= totalBookPages;

  const showFamilySection = isFamilyCompanion(readingForm.companionType);

  const resetReadingForm = () => {
    setReadingForm({
      id: null,
      bookTitle: "",
      author: "",
      totalPages: "",
      pagesReadToday: "",
      date: getTodayStr(),
      companionType: COMPANION_OPTIONS[0],
      familyEntries: [
        { relation: "", bookTitle: "", pagesRead: "", note: "" },
      ],
      rating: 5,
      comment: "",
    });
  };

  const handleFamilyEntryChange = (index, field, value) => {
    setReadingForm((prev) => {
      const next = [...prev.familyEntries];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, familyEntries: next };
    });
  };

  const handleAddFamilyEntryRow = () => {
    setReadingForm((prev) => ({
      ...prev,
      familyEntries: [
        ...prev.familyEntries,
        { relation: "", bookTitle: "", pagesRead: "", note: "" },
      ],
    }));
  };

  const handleRemoveFamilyEntryRow = (index) => {
    setReadingForm((prev) => {
      const next = prev.familyEntries.filter((_, i) => i !== index);
      return {
        ...prev,
        familyEntries:
          next.length > 0
            ? next
            : [{ relation: "", bookTitle: "", pagesRead: "", note: "" }],
      };
    });
  };

  const handleSaveReading = async (e) => {
    e.preventDefault();
    if (!currentUser || currentUser.role !== "student") return;

    const totalPages = Number(readingForm.totalPages);
    const pagesReadToday = Number(readingForm.pagesReadToday);

    if (!readingForm.bookTitle.trim() || !readingForm.author.trim()) {
      showToast("Kitap adı ve yazar adı zorunludur.", "error");
      return;
    }
    if (!totalPages || totalPages <= 0 || !pagesReadToday || pagesReadToday <= 0) {
      showToast("Sayfa sayıları 0'dan büyük olmalıdır.", "error");
      return;
    }

    const prevPagesForBook = readings
      .filter(
        (r) =>
          r.studentId === currentUser.id &&
          r.id !== readingForm.id &&
          (r.bookTitle || "").trim().toLowerCase() ===
            readingForm.bookTitle.trim().toLowerCase()
      )
      .reduce((sum, r) => sum + (Number(r.pagesReadToday) || 0), 0);

    const remainingPages = Math.max(totalPages - prevPagesForBook, 0);

    if (prevPagesForBook >= totalPages && remainingPages === 0) {
      showToast("Bu kitabın tüm sayfaları zaten tamamlanmış.", "error");
      return;
    }

    if (pagesReadToday > remainingPages) {
      showToast(
        `Bu kitapta kalan sayfa ${remainingPages}. En fazla ${remainingPages} sayfa girebilirsin.`,
        "error"
      );
      return;
    }

    try {
      const cumulativePages = prevPagesForBook + pagesReadToday;
      const isCompleted = cumulativePages >= totalPages;
      const companionType = readingForm.companionType || COMPANION_OPTIONS[0];
      const familyActive = isFamilyCompanion(companionType);

      const cleanedFamilyEntries = familyActive
        ? readingForm.familyEntries
            .map((f) => ({
              relation: (f.relation || "").trim() || "Aile Yakını",
              bookTitle: (f.bookTitle || "").trim(),
              pagesRead: Number(f.pagesRead) || 0,
              note: (f.note || "").trim(),
            }))
            .filter(
              (f) => f.bookTitle || f.pagesRead > 0 || f.note || f.relation
            )
        : [];

      const firstFamily = cleanedFamilyEntries[0] || null;
      const lockedDate = getTodayStr();

      const payload = {
        studentId: currentUser.id,
        studentName: currentUser.fullName,
        schoolId: currentUser.schoolId,
        teacherId: currentUser.teacherId || null,
        branch: currentUser.branch || "",
        bookTitle: readingForm.bookTitle.trim(),
        author: readingForm.author.trim(),
        totalPages,
        pagesReadToday,
        cumulativePages,
        isCompleted,
        date: lockedDate,
        companionType,
        companionNote: "",
        familyMemberRead: familyActive && cleanedFamilyEntries.length > 0,
        familyEntries: cleanedFamilyEntries,
        familyMemberRelation: firstFamily ? firstFamily.relation : "",
        familyBookTitle: firstFamily ? firstFamily.bookTitle : "",
        familyPagesRead: firstFamily ? firstFamily.pagesRead : 0,
        familyNote: firstFamily ? firstFamily.note : "",
        rating: isCompleted ? Number(readingForm.rating) || 5 : null,
        comment: isCompleted ? readingForm.comment.trim() : "",
      };

      if (readingForm.id) {
        await updateDoc(doc(db, COLS.READINGS, readingForm.id), payload);
        showToast("Okuma kaydı güncellendi.");
      } else {
        await addDoc(collection(db, COLS.READINGS), {
          ...payload,
          createdAt: new Date().toISOString(),
        });
        showToast(
          isCompleted
            ? "Tebrikler! Kitabı tamamladınız ve yorumunuz kaydedildi."
            : `${pagesReadToday} sayfa okuma kaydınız eklendi!`
        );
      }

      resetReadingForm();
    } catch (err) {
      showToast("Okuma kaydı eklenemedi: " + err.message, "error");
    }
  };

  const executeDelete = async () => {
    if (!deleteConfirm) return;
    const { type, item } = deleteConfirm;

    try {
      if (type === "school") {
        const batch = writeBatch(db);
        batch.delete(doc(db, COLS.SCHOOLS, item.id));
        users
          .filter((u) => u.schoolId === item.id)
          .forEach((u) => batch.delete(doc(db, COLS.USERS, u.id)));
        readings
          .filter((r) => r.schoolId === item.id)
          .forEach((r) => batch.delete(doc(db, COLS.READINGS, r.id)));
        await batch.commit();
        showToast("Okul ve bağlı tüm kayıtlar silindi.");
      } else if (type === "user") {
        const batch = writeBatch(db);
        batch.delete(doc(db, COLS.USERS, item.id));
        if (item.role === "student") {
          readings
            .filter((r) => r.studentId === item.id)
            .forEach((r) => batch.delete(doc(db, COLS.READINGS, r.id)));
        }
        await batch.commit();
        showToast("Kullanıcı kaydı silindi.");
      } else if (type === "reading") {
        const batch = writeBatch(db);
        batch.delete(doc(db, COLS.READINGS, item.id));
        await batch.commit();
        showToast("Okuma kaydı silindi.");
      }
    } catch (err) {
      showToast("Silme işlemi başarısız: " + err.message, "error");
    } finally {
      setDeleteConfirm(null);
    }
  };

  const handleExportBackup = () => {
    if (!currentUser) return;
    const stamp = getTodayStr();

    if (currentUser.role === "admin") {
      downloadJson(`oku-yorum-yedek-sistem-${stamp}.json`, {
        exportedAt: new Date().toISOString(),
        scope: "admin",
        schools,
        users,
        readings,
        loginLogs,
      });
      showToast("Tüm sistem yedeği indirildi.");
      return;
    }

    if (currentUser.role === "school_admin") {
      const sSchool = schools.filter((s) => s.id === currentUser.schoolId);
      const sUsers = users.filter(
        (u) => u.schoolId === currentUser.schoolId && u.role !== "admin"
      );
      const sReadings = readings.filter(
        (r) => r.schoolId === currentUser.schoolId
      );
      const sLogs = loginLogs.filter(
        (l) => l.schoolId === currentUser.schoolId
      );
      downloadJson(`oku-yorum-yedek-okul-${stamp}.json`, {
        exportedAt: new Date().toISOString(),
        scope: "school_admin",
        schoolId: currentUser.schoolId,
        schools: sSchool,
        users: sUsers,
        readings: sReadings,
        loginLogs: sLogs,
      });
      showToast("Okul yedeği indirildi.");
      return;
    }

    if (currentUser.role === "teacher") {
      const tStudents = users.filter(
        (u) =>
          u.role === "student" &&
          u.schoolId === currentUser.schoolId &&
          (!u.teacherId ||
            u.teacherId === currentUser.id ||
            u.branch === currentUser.branch)
      );
      const studentIds = new Set(tStudents.map((s) => s.id));
      const tReadings = readings.filter((r) => studentIds.has(r.studentId));
      downloadJson(`oku-yorum-yedek-sinif-${stamp}.json`, {
        exportedAt: new Date().toISOString(),
        scope: "teacher",
        schoolId: currentUser.schoolId,
        teacherId: currentUser.id,
        branch: currentUser.branch || "",
        users: tStudents,
        readings: tReadings,
      });
      showToast("Sınıf ve okuma yedeği indirildi.");
    }
  };

  const handleSelectBackupFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !currentUser) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || "{}"));
        if (!parsed || typeof parsed !== "object") {
          showToast("Geçersiz yedek dosyası.", "error");
          return;
        }
        setRestoreConfirm({
          fileName: file.name,
          exportedAt: parsed.exportedAt || "-",
          schools: Array.isArray(parsed.schools) ? parsed.schools : [],
          users: Array.isArray(parsed.users) ? parsed.users : [],
          readings: Array.isArray(parsed.readings) ? parsed.readings : [],
          loginLogs: Array.isArray(parsed.loginLogs) ? parsed.loginLogs : [],
        });
      } catch {
        showToast("JSON dosyası okunamadı.", "error");
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const executeRestoreBackup = async () => {
    if (!restoreConfirm || !currentUser) return;
    setRestoreBusy(true);

    try {
      const batch = writeBatch(db);
      let count = 0;

      if (currentUser.role === "admin") {
        for (const s of restoreConfirm.schools) {
          if (!s?.id) continue;
          const { id, ...rest } = s;
          batch.set(doc(db, COLS.SCHOOLS, id), rest, { merge: true });
          count++;
        }
        for (const u of restoreConfirm.users) {
          if (!u?.id) continue;
          const { id, ...rest } = u;
          batch.set(doc(db, COLS.USERS, id), rest, { merge: true });
          count++;
        }
        for (const r of restoreConfirm.readings) {
          if (!r?.id) continue;
          const { id, ...rest } = r;
          batch.set(doc(db, COLS.READINGS, id), rest, { merge: true });
          count++;
        }
        for (const l of restoreConfirm.loginLogs) {
          if (!l?.id) continue;
          const { id, ...rest } = l;
          batch.set(doc(db, COLS.LOGIN_LOGS, id), rest, { merge: true });
          count++;
        }
      } else if (currentUser.role === "school_admin") {
        for (const u of restoreConfirm.users) {
          if (!u?.id || u.role === "admin") continue;
          const { id, ...rest } = u;
          batch.set(
            doc(db, COLS.USERS, id),
            { ...rest, schoolId: currentUser.schoolId },
            { merge: true }
          );
          count++;
        }
        for (const r of restoreConfirm.readings) {
          if (!r?.id) continue;
          const { id, ...rest } = r;
          batch.set(
            doc(db, COLS.READINGS, id),
            { ...rest, schoolId: currentUser.schoolId },
            { merge: true }
          );
          count++;
        }
      } else if (currentUser.role === "teacher") {
        for (const u of restoreConfirm.users) {
          if (!u?.id || u.role !== "student") continue;
          const { id, ...rest } = u;
          batch.set(
            doc(db, COLS.USERS, id),
            {
              ...rest,
              schoolId: currentUser.schoolId,
              teacherId: currentUser.id,
            },
            { merge: true }
          );
          count++;
        }
        for (const r of restoreConfirm.readings) {
          if (!r?.id) continue;
          const { id, ...rest } = r;
          batch.set(
            doc(db, COLS.READINGS, id),
            { ...rest, schoolId: currentUser.schoolId },
            { merge: true }
          );
          count++;
        }
      }

      if (count > 0) {
        await batch.commit();
      }
      showToast(`Yedek geri yüklendi (${count} kayıt işlendi).`);
    } catch (err) {
      showToast("Geri yükleme hatası: " + err.message, "error");
    } finally {
      setRestoreBusy(false);
      setRestoreConfirm(null);
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
          <div className="bg-indigo-600 px-6 py-7 text-white text-center">
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center mx-auto mb-3">
              <BookOpen className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">OKU-YORUM</h1>
            <p className="text-indigo-100 text-sm mt-1">
              Okuma Takip, Değerlendirme ve Raporlama Platformu
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {loginError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Kullanıcı Adı
              </label>
              <input
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Kullanıcı adınız"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Parola
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold text-sm transition cursor-pointer"
            >
              {loginLoading ? "Giriş yapılıyor..." : "Sisteme Giriş Yap"}
            </button>

            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-end">
              <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {dbReady ? "Firestore Bağlı" : "Bağlanıyor..."}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500 leading-relaxed">
              Bu uygulama <strong>Tosya Bilim ve Sanat Merkezi</strong>{" "}
              tarafından geliştirilmiştir. Aralık 2026
            </div>
          </form>
        </div>
      </div>
    );
  }

  const currentSchool = schools.find((s) => s.id === currentUser.schoolId);
  const schoolTeachers = users.filter(
    (u) => u.role === "teacher" && u.schoolId === currentUser.schoolId
  );
  const myStudents = users.filter(
    (u) =>
      u.role === "student" &&
      u.schoolId === currentUser.schoolId &&
      (!u.teacherId ||
        u.teacherId === currentUser.id ||
        u.branch === currentUser.branch)
  );

  const teacherReadingsFiltered = readings
    .filter((r) => myStudents.some((s) => s.id === r.studentId))
    .filter((r) => {
      const famList = getFamilyEntriesFromReading(r);
      if (sharingFilter === "shared")
        return (
          famList.length > 0 ||
          (r.companionType && r.companionType !== COMPANION_OPTIONS[0])
        );
      if (sharingFilter === "noted")
        return famList.some((f) => (f.note || "").trim());
      return true;
    })
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-white text-sm font-medium flex items-center gap-2 ${
            toast.type === "error" ? "bg-red-600" : "bg-emerald-600"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight">OKU-YORUM</span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                    ROLE_BADGES[currentUser.role] || ""
                  }`}
                >
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {currentUser.fullName}
                {currentSchool ? ` • ${currentSchool.name}` : ""}
                {currentUser.branch ? ` • ${currentUser.branch}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentUser.role === "student" && (
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                <Trophy className="w-3.5 h-3.5 text-amber-600" />
                <span>Genel Puan: {myGeneralScore.totalScore}</span>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs text-slate-600">
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              <span>
                Giriş: <strong>{currentUser.loginCount || 1}</strong>
              </span>
            </div>

            <button
              onClick={() => {
                setOldPwd("");
                setNewPwd("");
                setConfirmPwd("");
                setPwdError("");
                setPwdModalOpen(true);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-indigo-600" />
              <span className="hidden md:inline">Parola Değiştir</span>
            </button>

            <button
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 flex gap-2 border-t border-slate-100 overflow-x-auto">
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "dashboard"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Yönetim & Takip</span>
          </button>

          <button
            onClick={() => setActiveTab("reports")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "reports"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Raporlar & Puanlar</span>
          </button>

          <button
            onClick={() => setActiveTab("scoring")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "scoring"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Info className="w-4 h-4" />
            <span>Puanlama Mantığı</span>
          </button>

          {currentUser.role !== "student" && (
            <button
              onClick={() => setActiveTab("backup")}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === "backup"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>Yedekle & Geri Yükle</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {activeTab === "scoring" && <ScoringGuideSection />}

        {/* ================= ADMIN PANELİ ================= */}
        {currentUser.role === "admin" && activeTab === "dashboard" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-fit">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <School className="w-5 h-5 text-indigo-600" />
                  <span>
                    {schoolForm.id ? "Okul & Müdür Düzenle" : "Yeni Okul Ekle"}
                  </span>
                </h2>
                {schoolForm.id && (
                  <button
                    onClick={() =>
                      setSchoolForm({
                        id: null,
                        name: "",
                        city: "",
                        district: "",
                        isActive: true,
                        principalId: null,
                        principalName: "",
                        principalUsername: "",
                        principalPassword: "123",
                      })
                    }
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    İptal
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveSchool} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Okul Adı *
                  </label>
                  <input
                    type="text"
                    value={schoolForm.name}
                    onChange={(e) =>
                      setSchoolForm({ ...schoolForm, name: e.target.value })
                    }
                    placeholder="örn: Atatürk Ortaokulu"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      İl
                    </label>
                    <input
                      type="text"
                      value={schoolForm.city}
                      onChange={(e) =>
                        setSchoolForm({ ...schoolForm, city: e.target.value })
                      }
                      placeholder="Kastamonu"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      İlçe
                    </label>
                    <input
                      type="text"
                      value={schoolForm.district}
                      onChange={(e) =>
                        setSchoolForm({ ...schoolForm, district: e.target.value })
                      }
                      placeholder="Tosya"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-indigo-700 mb-2">
                    Okul Yöneticisi (Müdür) Hesabı
                  </p>
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={schoolForm.principalName}
                      onChange={(e) =>
                        setSchoolForm({
                          ...schoolForm,
                          principalName: e.target.value,
                        })
                      }
                      placeholder="Okul Yöneticisi Ad Soyad *"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={schoolForm.principalUsername}
                      onChange={(e) =>
                        setSchoolForm({
                          ...schoolForm,
                          principalUsername: e.target.value,
                        })
                      }
                      placeholder="Müdür Kullanıcı Adı *"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={schoolForm.principalPassword}
                      onChange={(e) =>
                        setSchoolForm({
                          ...schoolForm,
                          principalPassword: e.target.value,
                        })
                      }
                      placeholder={
                        schoolForm.id
                          ? "Yeni parola (boşsa değişmez)"
                          : "İlk Parola (örn: 123)"
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                  <input
                    type="checkbox"
                    checked={schoolForm.isActive}
                    onChange={(e) =>
                      setSchoolForm({ ...schoolForm, isActive: e.target.checked })
                    }
                  />
                  <span>Okul ve müdür hesabı aktif</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {schoolForm.id ? "Değişiklikleri Kaydet" : "Okul Ekle"}
                  </span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <h2 className="font-bold text-base mb-4">
                Kayıtlı Okullar, Müdürler ve Sistem Giriş Sayıları
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 rounded-l-xl">Okul</th>
                      <th className="px-3 py-2.5">Müdür & Giriş</th>
                      <th className="px-3 py-2.5">Öğretmen / Öğrenci</th>
                      <th className="px-3 py-2.5">Okunan Sayfa</th>
                      <th className="px-3 py-2.5 rounded-r-xl text-right">
                        İşlem
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schools.map((school) => {
                      const principal = users.find(
                        (u) =>
                          u.schoolId === school.id && u.role === "school_admin"
                      );
                      const tCount = users.filter(
                        (u) => u.schoolId === school.id && u.role === "teacher"
                      ).length;
                      const sCount = users.filter(
                        (u) => u.schoolId === school.id && u.role === "student"
                      ).length;
                      const pageSum = readings
                        .filter((r) => r.schoolId === school.id)
                        .reduce(
                          (acc, r) => acc + (Number(r.pagesReadToday) || 0),
                          0
                        );

                      return (
                        <tr key={school.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-3">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{school.name}</span>
                              {school.isActive === false && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                  Pasif
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {[school.district, school.city]
                                .filter(Boolean)
                                .join(" / ") || "-"}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {principal ? (
                              <div>
                                <div className="font-medium text-slate-800">
                                  {principal.fullName}{" "}
                                  <span className="text-xs text-slate-400">
                                    (@{principal.username})
                                  </span>
                                </div>
                                <div className="text-xs text-indigo-700 font-medium">
                                  {principal.loginCount || 0} kez girdi • Son:{" "}
                                  {formatDateTime(principal.lastLoginAt)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Müdür yok
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs">
                            <div>
                              Öğretmen: <strong>{tCount}</strong>
                            </div>
                            <div>
                              Öğrenci: <strong>{sCount}</strong>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-bold text-indigo-600">
                            {pageSum.toLocaleString("tr-TR")}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                onClick={() => startEditSchool(school)}
                                title="Düzenle"
                                className="p-2 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() =>
                                  setDeleteConfirm({ type: "school", item: school })
                                }
                                title="Sil"
                                className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {schools.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-8 text-center text-slate-400 text-sm"
                        >
                          Henüz okul eklenmemiş. Sol panelden ilk okulu
                          ekleyebilirsin.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= OKUL YÖNETİCİSİ PANELİ ================= */}
        {currentUser.role === "school_admin" && activeTab === "dashboard" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-fit">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-600" />
                  <span>
                    {teacherForm.id
                      ? "Öğretmen Düzenle"
                      : "Görevli Öğretmen Ekle"}
                  </span>
                </h2>
                {teacherForm.id && (
                  <button
                    onClick={() =>
                      setTeacherForm({
                        id: null,
                        fullName: "",
                        username: "",
                        password: "123",
                        branch: "6-A",
                        isActive: true,
                      })
                    }
                    className="text-xs text-slate-500 cursor-pointer"
                  >
                    İptal
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveTeacher} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Öğretmen Ad Soyad *
                  </label>
                  <input
                    type="text"
                    value={teacherForm.fullName}
                    onChange={(e) =>
                      setTeacherForm({ ...teacherForm, fullName: e.target.value })
                    }
                    placeholder="örn: Ayşe Demir"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kullanıcı Adı *
                  </label>
                  <input
                    type="text"
                    value={teacherForm.username}
                    onChange={(e) =>
                      setTeacherForm({ ...teacherForm, username: e.target.value })
                    }
                    placeholder="örn: ayse.demir"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Sınıf / Şube
                    </label>
                    <input
                      type="text"
                      value={teacherForm.branch}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, branch: e.target.value })
                      }
                      placeholder="6-A"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {teacherForm.id ? "Yeni Parola" : "İlk Parola"}
                    </label>
                    <input
                      type="text"
                      value={teacherForm.password}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, password: e.target.value })
                      }
                      placeholder={teacherForm.id ? "Boşsa değişmez" : "123"}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={teacherForm.isActive}
                    onChange={(e) =>
                      setTeacherForm({ ...teacherForm, isActive: e.target.checked })
                    }
                  />
                  <span>Öğretmen hesabı aktif</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{teacherForm.id ? "Güncelle" : "Öğretmen Ekle"}</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="font-bold text-base">
                  Okul Öğretmenleri & Sisteme Giriş Sayıları
                </h2>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    placeholder="Öğretmen ara..."
                    className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 rounded-l-xl">Öğretmen</th>
                      <th className="px-3 py-2.5">Şube</th>
                      <th className="px-3 py-2.5">Giriş Sayısı</th>
                      <th className="px-3 py-2.5">Son Giriş</th>
                      <th className="px-3 py-2.5 rounded-r-xl text-right">
                        İşlem
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schoolTeachers
                      .filter((t) =>
                        (t.fullName + " " + t.username)
                          .toLowerCase()
                          .includes(teacherSearch.toLowerCase())
                      )
                      .map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-3">
                            <div className="font-semibold flex items-center gap-1.5">
                              <span>{t.fullName}</span>
                              {t.isActive === false && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                  Pasif
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              @{t.username}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-medium">
                            {t.branch || "-"}
                          </td>
                          <td className="px-3 py-3">
                            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs">
                              {t.loginCount || 0} giriş
                            </span>
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600">
                            {formatDateTime(t.lastLoginAt)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                onClick={() =>
                                  setTeacherForm({
                                    id: t.id,
                                    fullName: t.fullName || "",
                                    username: t.username || "",
                                    password: "",
                                    branch: t.branch || "6-A",
                                    isActive: t.isActive !== false,
                                  })
                                }
                                className="p-2 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() =>
                                  setDeleteConfirm({ type: "user", item: t })
                                }
                                className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    {schoolTeachers.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-8 text-center text-slate-400 text-sm"
                        >
                          Bu okulda henüz görevli öğretmen yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= ÖĞRETMEN PANELİ ================= */}
        {currentUser.role === "teacher" && activeTab === "dashboard" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-fit">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-amber-600" />
                  <span>
                    {studentForm.id ? "Öğrenci Düzenle" : "Sınıfa Öğrenci Ekle"}
                  </span>
                </h2>
                {studentForm.id && (
                  <button
                    onClick={() =>
                      setStudentForm({
                        id: null,
                        fullName: "",
                        username: "",
                        password: "123",
                        branch: currentUser.branch || "6-A",
                        isActive: true,
                      })
                    }
                    className="text-xs text-slate-500 cursor-pointer"
                  >
                    İptal
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveStudent} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Öğrenci Ad Soyad *
                  </label>
                  <input
                    type="text"
                    value={studentForm.fullName}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, fullName: e.target.value })
                    }
                    placeholder="örn: Mehmet Kaya"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kullanıcı Adı / Öğrenci No *
                  </label>
                  <input
                    type="text"
                    value={studentForm.username}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, username: e.target.value })
                    }
                    placeholder="örn: ogr101"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Şube
                    </label>
                    <input
                      type="text"
                      value={studentForm.branch}
                      onChange={(e) =>
                        setStudentForm({ ...studentForm, branch: e.target.value })
                      }
                      placeholder="6-A"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {studentForm.id ? "Yeni Parola" : "İlk Parola"}
                    </label>
                    <input
                      type="text"
                      value={studentForm.password}
                      onChange={(e) =>
                        setStudentForm({ ...studentForm, password: e.target.value })
                      }
                      placeholder={studentForm.id ? "Boşsa değişmez" : "123"}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={studentForm.isActive}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, isActive: e.target.checked })
                    }
                  />
                  <span>Öğrenci hesabı aktif</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{studentForm.id ? "Güncelle" : "Öğrenci Ekle"}</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="font-bold text-base">
                    Sınıf Öğrencileri — Genel Puan, Giriş & Okuma Durumu
                  </h2>
                  <div className="flex gap-1.5">
                    {[
                      { id: "all", label: "Tümü" },
                      { id: "active", label: "50+ Sayfa" },
                      { id: "nologin", label: "Hiç Girmeyen" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setStudentFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                          studentFilter === f.id
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 rounded-l-xl">Öğrenci</th>
                        <th className="px-3 py-2.5">Genel Puan</th>
                        <th className="px-3 py-2.5">Okunan Sayfa</th>
                        <th className="px-3 py-2.5">Giriş</th>
                        <th className="px-3 py-2.5 rounded-r-xl text-right">
                          İşlem
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myStudents
                        .map((st) => {
                          const stReadings = readings.filter(
                            (r) => r.studentId === st.id
                          );
                          const scoreInfo = calculateScoreBreakdown(stReadings);
                          return {
                            ...st,
                            totalRead: scoreInfo.childPages,
                            readCount: stReadings.length,
                            scoreInfo,
                          };
                        })
                        .filter((st) => {
                          if (studentFilter === "active") return st.totalRead >= 50;
                          if (studentFilter === "nologin")
                            return (st.loginCount || 0) === 0;
                          return true;
                        })
                        .map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-3">
                              <div className="font-semibold">{st.fullName}</div>
                              <div className="text-xs text-slate-500">
                                @{st.username} • {st.branch || "-"}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="font-bold text-indigo-700">
                                {st.scoreInfo.totalScore} puan
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Ham: {st.scoreInfo.childScore} • Aile: +
                                {st.scoreInfo.familyScore}
                              </div>
                            </td>
                            <td className="px-3 py-3 font-bold text-emerald-700">
                              {st.totalRead} sayfa{" "}
                              <span className="text-xs font-normal text-slate-500">
                                ({st.scoreInfo.streak}g seri)
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-600">
                              <div>
                                <strong>{st.loginCount || 0}</strong> kez
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatDateTime(st.lastLoginAt)}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex gap-1">
                                <button
                                  onClick={() =>
                                    setStudentForm({
                                      id: st.id,
                                      fullName: st.fullName || "",
                                      username: st.username || "",
                                      password: "",
                                      branch: st.branch || currentUser.branch || "6-A",
                                      isActive: st.isActive !== false,
                                    })
                                  }
                                  className="p-2 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() =>
                                    setDeleteConfirm({ type: "user", item: st })
                                  }
                                  className="p-2 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-bold text-base">
                    Öğrenci Okuma Kayıtları, Aile Katılımı & Yorumlar
                  </h3>
                  <div className="flex gap-1.5">
                    {[
                      { id: "all", label: "Tümü" },
                      { id: "shared", label: "Paylaşımlı / Aile" },
                      { id: "noted", label: "Notlu" },
                    ].map((sf) => (
                      <button
                        key={sf.id}
                        onClick={() => setSharingFilter(sf.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                          sharingFilter === sf.id
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {teacherReadingsFiltered.slice(0, 15).map((r) => {
                    const famList = getFamilyEntriesFromReading(r);
                    return (
                      <div
                        key={r.id}
                        className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold">
                            {r.studentName}{" "}
                            <span className="text-slate-400 font-normal">•</span>{" "}
                            <span className="text-indigo-700">{r.bookTitle}</span>{" "}
                            <span className="text-xs text-slate-500">
                              ({r.author})
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            Tarih:{" "}
                            <strong>
                              {r.date || formatDateOnly(r.createdAt)}
                            </strong>{" "}
- Bugün okunan:{" "}
                            <strong>{r.pagesReadToday} sayfa</strong> / Toplam:{" "}
                            {r.totalPages} sayfa
                            {r.companionType &&
                            r.companionType !== COMPANION_OPTIONS[0]
                              ? ` • ${r.companionType}`
                              : ""}
                          </div>
                          {famList.length > 0 && (
                            <div className="mt-1.5 space-y-1">
                              {famList.map((f, fIdx) => (
                                <div
                                  key={fIdx}
                                  className="text-xs text-emerald-900 bg-emerald-50/80 border border-emerald-200/70 px-2.5 py-1.5 rounded-lg"
                                >
                                  <strong>
                                    Evde Okuyan Yakın ({f.relation || "Yakın"}):
                                  </strong>{" "}
                                  {f.bookTitle || "Kitap belirtilmedi"}
                                  {f.pagesRead ? ` • ${f.pagesRead} sayfa` : ""}
                                  {f.note ? ` — “${f.note}”` : ""}
                                </div>
                              ))}
                            </div>
                          )}
                          {r.comment && (
                            <p className="text-xs italic text-slate-700 mt-1.5 bg-white p-2 rounded-lg border border-slate-200">
                              “{r.comment}” {r.rating ? `(${r.rating}/5 ★)` : ""}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() =>
                            setDeleteConfirm({ type: "reading", item: r })
                          }
                          title="Kaydı Sil"
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                  {teacherReadingsFiltered.length === 0 && (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Seçili filtreye uygun kayıt bulunamadı.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= ÖĞRENCİ PANELİ ================= */}
        {currentUser.role === "student" && activeTab === "dashboard" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-fit">
              <h2 className="font-bold text-base mb-3 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600" />
                <span>
                  {readingForm.id
                    ? "Okuma Kaydını Düzenle"
                    : "Bugünkü Okumamı Ekle"}
                </span>
              </h2>

              {activeBookInfo && !readingForm.id && (
                <div className="mb-4 p-3 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-semibold text-indigo-900">
                      Devam Eden Kitap: {activeBookInfo.bookTitle}
                    </div>
                    <div className="text-indigo-700">
                      {activeBookInfo.readSoFar} / {activeBookInfo.totalPages}{" "}
                      sayfa okundu (Kalan:{" "}
                      {Math.max(
                        activeBookInfo.totalPages - activeBookInfo.readSoFar,
                        0
                      )}
                      )
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReadingForm((prev) => ({
                        ...prev,
                        bookTitle: activeBookInfo.bookTitle,
                        author: activeBookInfo.author,
                        totalPages: String(activeBookInfo.totalPages),
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium shrink-0 cursor-pointer"
                  >
                    Devam Et
                  </button>
                </div>
              )}

              <form onSubmit={handleSaveReading} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kitap Adı *
                  </label>
                  <input
                    type="text"
                    value={readingForm.bookTitle}
                    onChange={(e) =>
                      setReadingForm({ ...readingForm, bookTitle: e.target.value })
                    }
                    placeholder="Kitap adını yazın"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Yazar *
                  </label>
                  <input
                    type="text"
                    value={readingForm.author}
                    onChange={(e) =>
                      setReadingForm({ ...readingForm, author: e.target.value })
                    }
                    placeholder="Yazar adı"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Kitap Sayfa Sayısı *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={readingForm.totalPages}
                      onChange={(e) =>
                        setReadingForm({
                          ...readingForm,
                          totalPages: e.target.value,
                        })
                      }
                      placeholder="örn: 200"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Bugün Okunan Sayfa *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={readingForm.pagesReadToday}
                      onChange={(e) =>
                        setReadingForm({
                          ...readingForm,
                          pagesReadToday: e.target.value,
                        })
                      }
                      placeholder="örn: 20"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                      required
                    />
                  </div>
                </div>

                {totalBookPages > 0 && readingForm.bookTitle.trim() && (
                  <div className="text-[11px] text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                    Daha önce okunan: <strong>{previousPagesRead}</strong> • Kalan
                    sayfa: <strong>{remainingBookPages}</strong>
                  </div>
                )}

                {totalBookPages > 0 && todayPagesInput > remainingBookPages && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                    Bu kitapta kalan sayfa <strong>{remainingBookPages}</strong>.
                    En fazla <strong>{remainingBookPages}</strong> sayfa
                    girebilirsin.
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Okuma Tarihi (Değiştirilemez)
                  </label>
                  <input
                    type="date"
                    value={readingForm.date || getTodayStr()}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 text-sm cursor-not-allowed select-none"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-indigo-600" />
                    <span>Okuma Şekli</span>
                  </label>

                  <select
                    value={readingForm.companionType}
                    onChange={(e) =>
                      setReadingForm({
                        ...readingForm,
                        companionType: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {COMPANION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>

                  {showFamilySection && (
                    <div className="space-y-2 pt-1">
                      {readingForm.familyEntries.map((entry, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-emerald-900">
                              Aile Bireyi #{idx + 1}
                            </span>
                            {readingForm.familyEntries.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveFamilyEntryRow(idx)}
                                className="text-[11px] text-red-600 hover:underline cursor-pointer"
                              >
                                Kaldır
                              </button>
                            )}
                          </div>

                          <input
                            type="text"
                            value={entry.relation}
                            onChange={(e) =>
                              handleFamilyEntryChange(
                                idx,
                                "relation",
                                e.target.value
                              )
                            }
                            placeholder="Yakınlık (örn: Anne, Baba, Kardeş)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                          />

                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={entry.bookTitle}
                              onChange={(e) =>
                                handleFamilyEntryChange(
                                  idx,
                                  "bookTitle",
                                  e.target.value
                                )
                              }
                              placeholder="Okuduğu kitap"
                              className="col-span-2 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                            />
                            <input
                              type="number"
                              min="0"
                              value={entry.pagesRead}
                              onChange={(e) =>
                                handleFamilyEntryChange(
                                  idx,
                                  "pagesRead",
                                  e.target.value
                                )
                              }
                              placeholder="Sayfa"
                              className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                            />
                          </div>

                          <input
                            type="text"
                            value={entry.note}
                            onChange={(e) =>
                              handleFamilyEntryChange(idx, "note", e.target.value)
                            }
                            placeholder="Kısa not..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                          />
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={handleAddFamilyEntryRow}
                        className="w-full py-1.5 px-2.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aile Bireyi Ekle</span>
                      </button>
                    </div>
                  )}
                </div>

                {willCompleteBook && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <div className="text-xs font-semibold text-amber-900 flex items-center gap-1">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                      <span>Kitabı Tamamladın! Kısa Yorumunu Bırak</span>
                    </div>
                    <select
                      value={readingForm.rating}
                      onChange={(e) =>
                        setReadingForm({
                          ...readingForm,
                          rating: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    >
                      <option value={5}>5 Yıldız — Harikaydı</option>
                      <option value={4}>4 Yıldız — Çok Güzeldi</option>
                      <option value={3}>3 Yıldız — Fena Değildi</option>
                      <option value={2}>2 Yıldız — Pek Benlik Değildi</option>
                      <option value={1}>1 Yıldız — Beğenmedim</option>
                    </select>
                    <textarea
                      rows={2}
                      value={readingForm.comment}
                      onChange={(e) =>
                        setReadingForm({
                          ...readingForm,
                          comment: e.target.value,
                        })
                      }
                      placeholder="Bu kitap sana ne düşündürdü?"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    {readingForm.id ? "Kaydı Güncelle" : "Okumayı Kaydet"}
                  </button>
                  {readingForm.id && (
                    <button
                      type="button"
                      onClick={resetReadingForm}
                      className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs cursor-pointer"
                    >
                      İptal
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <h2 className="font-bold text-base mb-4">Okuma Geçmişim</h2>
              <div className="space-y-3">
                {myReadings.map((r) => {
                  const famList = getFamilyEntriesFromReading(r);
                  return (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm text-slate-900">
                          {r.bookTitle}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            — {r.author}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Tarih:{" "}
                          <strong>
                            {r.date || formatDateOnly(r.createdAt)}
                          </strong>{" "}
- Bugün okunan:{" "}
                          <strong className="text-indigo-700">
                            {r.pagesReadToday} sayfa
                          </strong>{" "}
                          / {r.totalPages} sayfa
                        </div>
                        {r.companionType &&
                          r.companionType !== COMPANION_OPTIONS[0] && (
                            <div className="text-[11px] text-indigo-700 mt-1">
                              Okuma şekli: <strong>{r.companionType}</strong>
                            </div>
                          )}
                        {famList.length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {famList.map((f, fIdx) => (
                              <div
                                key={fIdx}
                                className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1.5 rounded-lg"
                              >
                                <strong>{f.relation || "Yakın"}</strong>
                                {f.bookTitle ? ` • “${f.bookTitle}”` : ""}
                                {f.pagesRead ? ` (${f.pagesRead} sayfa)` : ""}
                                {f.note ? ` — “${f.note}”` : ""}
                              </div>
                            ))}
                          </div>
                        )}
                        {r.comment && (
                          <p className="text-xs text-slate-700 mt-1.5 bg-white p-2 rounded-lg border border-slate-200">
                            “{r.comment}” {r.rating ? `(${r.rating}/5 ★)` : ""}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            const existingFam = getFamilyEntriesFromReading(r);
                            setReadingForm({
                              id: r.id,
                              bookTitle: r.bookTitle || "",
                              author: r.author || "",
                              totalPages: String(r.totalPages || ""),
                              pagesReadToday: String(r.pagesReadToday || ""),
                              date: getTodayStr(),
                              companionType:
                                r.companionType || COMPANION_OPTIONS[0],
                              familyEntries:
                                existingFam.length > 0
                                  ? existingFam.map((f) => ({
                                      relation: f.relation || "",
                                      bookTitle: f.bookTitle || "",
                                      pagesRead: f.pagesRead
                                        ? String(f.pagesRead)
                                        : "",
                                      note: f.note || "",
                                    }))
                                  : [
                                      {
                                        relation: "",
                                        bookTitle: "",
                                        pagesRead: "",
                                        note: "",
                                      },
                                    ],
                              rating: r.rating || 5,
                              comment: r.comment || "",
                            });
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteConfirm({ type: "reading", item: r })
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {myReadings.length === 0 && (
                  <p className="text-sm text-slate-400 text-center py-8">
                    Henüz okuma kaydı girmedin. Sol taraftan ilk okumayı
                    ekleyebilirsin!
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= RAPORLAR & PUANLAR (GENEL / YIL / AY) ================= */}
        {activeTab === "reports" && (
          <ReportSection
            currentUser={currentUser}
            schools={schools}
            users={users}
            allReadings={readings}
            loginLogs={loginLogs}
            availableYears={availableYears}
            reportScope={reportScope}
            setReportScope={setReportScope}
            selectedYear={selectedYear}
            setSelectedYear={setSelectedYear}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
          />
        )}

        {/* ================= YEDEKLE & GERİ YÜKLE ================= */}
        {activeTab === "backup" && currentUser.role !== "student" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base">Yedek Al (JSON İndir)</h2>
                  <p className="text-xs text-slate-500">
                    {currentUser.role === "admin"
                      ? "Tüm okul, kullanıcı, okuma ve giriş kayıtlarını indirir."
                      : currentUser.role === "school_admin"
                      ? "Okulunuzdaki öğretmen, öğrenci ve okuma kayıtlarını indirir."
                      : "Sınıfınızdaki öğrenci ve okuma kayıtlarını indirir."}
                  </p>
                </div>
              </div>

              <button
                onClick={handleExportBackup}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Yedek Dosyasını İndir</span>
              </button>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base">Yedekten Geri Yükle</h2>
                  <p className="text-xs text-slate-500">
                    Daha önce indirdiğin JSON yedeğini seçerek kayıtları
                    Firestore'a geri yükler.
                  </p>
                </div>
              </div>

              <label className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 text-slate-700 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>JSON Yedek Dosyası Seç</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleSelectBackupFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </main>

      {/* GERİ YÜKLEME ONAY MODALI */}
      {restoreConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-base mb-2">
              <DatabaseBackup className="w-5 h-5" />
              <span>Yedek Geri Yükleme Onayı</span>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Dosya: <strong>{restoreConfirm.fileName}</strong>
            </p>
            <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 mb-5">
              <div>Okul kaydı: {restoreConfirm.schools.length}</div>
              <div>Kullanıcı kaydı: {restoreConfirm.users.length}</div>
              <div>Okuma kaydı: {restoreConfirm.readings.length}</div>
              <div>Giriş kaydı: {restoreConfirm.loginLogs.length}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRestoreConfirm(null)}
                disabled={restoreBusy}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                onClick={executeRestoreBackup}
                disabled={restoreBusy}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white text-xs font-semibold cursor-pointer"
              >
                {restoreBusy ? "Yükleniyor..." : "Geri Yükle"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAROLA DEĞİŞTİRME MODALI */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-indigo-600" />
                <span>Parola Değiştir</span>
              </h3>
              {!currentUser.mustChangePassword && (
                <button
                  onClick={() => setPwdModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {currentUser.mustChangePassword && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                İlk girişiniz olduğu için lütfen yeni bir parola belirleyin.
              </div>
            )}

            {pwdError && (
              <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {pwdError}
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3">
              {!currentUser.mustChangePassword && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Mevcut Parola
                  </label>
                  <input
                    type="password"
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Yeni Parola
                </label>
                <input
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Yeni Parola (Tekrar)
                </label>
                <input
                  type="password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Parolayı Kaydet
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SİLME ONAY MODALI */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center gap-2 text-red-600 font-bold text-base mb-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Silme Onayı</span>
            </div>
            <p className="text-sm text-slate-600 mb-5">
              <strong>
                {deleteConfirm.item.name ||
                  deleteConfirm.item.fullName ||
                  deleteConfirm.item.bookTitle}
              </strong>{" "}
              kaydını silmek istediğine emin misin? Bu işlem geri alınamaz.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                onClick={executeDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Evet, Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ScoringGuideSection() {
  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              OKU-YORUM Puanlama Mantığı
            </h2>
            <p className="text-xs text-slate-500">
              Çocuğun kendi emeğini ana belirleyici tutan, aile katılımını ise
              destekleyici bonus olarak ekleyen ve Genel / Yıl / Ay bazında
              ayrışan puanlama kuralları
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <h3 className="font-bold text-base text-indigo-900 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-indigo-600" />
            <span>1. Çocuk Okuma Puanı (Ham Puan)</span>
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
            <li>
              Her 1 okunan sayfa = <strong>1 puan</strong>.
            </li>
            <li>
              Her farklı okuma günü = <strong>+10 puan</strong>.
            </li>
            <li>
              Bitirilen her kitap = <strong>+30 puan</strong>.
            </li>
            <li>
              Seri bonusu: <strong>3 gün = +15</strong>,{" "}
              <strong>7 gün = +40</strong>, <strong>14+ gün = +50</strong>{" "}
              (sonraki her 7 günde +50).
            </li>
          </ul>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <h3 className="font-bold text-base text-emerald-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600" />
            <span>2. Aile Katkı Puanı</span>
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
            <li>
              Aile bireylerinin okuduğu her <strong>4 sayfa = 1 puan</strong>.
            </li>
            <li>
              Katılan her farklı aile yakını = <strong>+10 puan</strong> (en
              fazla <strong>3 kişi / +30 puan</strong>).
            </li>
            <li>
              Toplam aile katkısı, çocuğun puanının <strong>%30'unu</strong>{" "}
              geçemez.
            </li>
          </ul>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <h3 className="font-bold text-base text-amber-900 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-amber-600" />
            <span>3. Genel, Yıl ve Ay Puanı</span>
          </h3>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
            <li>
              <strong>Genel Puan:</strong> Sistemdeki tüm kayıtların toplam
              puanıdır.
            </li>
            <li>
              <strong>Yıl Puanı:</strong> Seçilen yıla (örneğin 2026) ait
              okumaların puanıdır.
            </li>
            <li>
              <strong>Ay Puanı:</strong> Seçilen yıl içindeki her ayın (Ocak,
              Şubat, Mart...) kendi okuma kayıtlarından hesaplanan puanıdır.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function ReportSection({
  currentUser,
  schools,
  users,
  allReadings,
  loginLogs,
  availableYears,
  reportScope,
  setReportScope,
  selectedYear,
  setSelectedYear,
  selectedMonth,
  setSelectedMonth,
}) {
  const [showAllRaw, setShowAllRaw] = useState(false);
  const [showAllWithFamily, setShowAllWithFamily] = useState(false);

  const activeFilter = useMemo(() => {
    if (reportScope === "year") {
      return { year: selectedYear, month: "all" };
    }
    if (reportScope === "month") {
      return { year: selectedYear, month: selectedMonth };
    }
    return { year: "all", month: "all" };
  }, [reportScope, selectedYear, selectedMonth]);

  const activeMonthLabel =
    MONTHS_TR.find((m) => m.code === selectedMonth)?.label || selectedMonth;

  const activeScopeTitle =
    reportScope === "general"
      ? "Genel (Tüm Zamanlar)"
      : reportScope === "year"
      ? `${selectedYear} Yılı`
      : `${selectedYear} / ${activeMonthLabel}`;

  // ================= ÖĞRENCİ RAPORU =================
  if (currentUser.role === "student") {
    const mineAll = allReadings.filter((r) => r.studentId === currentUser.id);
    const generalScore = calculateScoreBreakdown(mineAll);
    const yearScore = calculateScoreBreakdown(mineAll, {
      year: selectedYear,
      month: "all",
    });
    const monthScore = calculateScoreBreakdown(mineAll, {
      year: selectedYear,
      month: selectedMonth,
    });
    const activeScore =
      reportScope === "general"
        ? generalScore
        : reportScope === "year"
        ? yearScore
        : monthScore;

    const myPages = activeScore.childPages;
    const streak = calculateStreak(mineAll);
    const bestStreak = calculateBestStreak(mineAll);
    const todayStr = getTodayStr();
    const readToday = mineAll.some(
      (r) => (r.date || formatDateOnly(r.createdAt)) === todayStr
    );
    const familyShares = mineAll.filter(
      (r) => getFamilyEntriesFromReading(r).length > 0
    );

    const bookMap = {};
    for (const r of mineAll) {
      const key = `${(r.bookTitle || "").trim().toLowerCase()}__${(
        r.author || ""
      )
        .trim()
        .toLowerCase()}`;
      if (!bookMap[key]) {
        bookMap[key] = {
          bookTitle: r.bookTitle,
          author: r.author,
          totalPages: Number(r.totalPages) || 0,
          readPages: 0,
          isCompleted: false,
          rating: null,
          comment: "",
        };
      }
      bookMap[key].readPages += Number(r.pagesReadToday) || 0;
      if (Number(r.totalPages) > bookMap[key].totalPages) {
        bookMap[key].totalPages = Number(r.totalPages);
      }
      if (r.isCompleted || bookMap[key].readPages >= bookMap[key].totalPages) {
        bookMap[key].isCompleted = true;
      }
      if (r.rating) bookMap[key].rating = r.rating;
      if (r.comment) bookMap[key].comment = r.comment;
    }

    const booksList = Object.values(bookMap);
    const completedBooks = booksList.filter((b) => b.isCompleted);

    const classmates = users.filter(
      (u) =>
        u.role === "student" &&
        u.schoolId === currentUser.schoolId &&
        u.branch === currentUser.branch
    );
    const ranked = classmates
      .map((c) => {
        const cReadings = allReadings.filter((r) => r.studentId === c.id);
        const cScore = calculateScoreBreakdown(cReadings, activeFilter);
        return {
          id: c.id,
          fullName: c.fullName,
          pages: cScore.childPages,
          totalScore: cScore.totalScore,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);

    const myRankIdx = ranked.findIndex((r) => r.id === currentUser.id);
    const myRank = myRankIdx >= 0 ? myRankIdx + 1 : null;
    const leaderPages = ranked.length > 0 ? ranked[0].pages : myPages;
    const gapToLeader = Math.max(leaderPages - myPages, 0);

    const badges = getStudentBadges(
      generalScore.childPages,
      completedBooks.length,
      streak
    );
    const earnedCount = badges.filter((b) => b.earned).length;

    const feedbackList = getMotivationFeedback({
      myPages: generalScore.childPages,
      completedBooksCount: completedBooks.length,
      streak,
      bestStreak,
      rank: myRank,
      classSize: ranked.length,
      gapToLeader,
      readToday,
    });

    const monthlyBreakdown12 = MONTHS_TR.map((m) => {
      const mScore = calculateScoreBreakdown(mineAll, {
        year: selectedYear,
        month: m.code,
      });
      return {
        ...m,
        ...mScore,
      };
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">
              Puanlarım: Genel, {selectedYear} Yılı & Aylık Döküm
            </h2>
            <p className="text-xs text-slate-500">
              Aktif görünüm: <strong>{activeScopeTitle}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              value={reportScope}
              onChange={(e) => setReportScope(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
            >
              <option value="general">Genel Puan (Tümü)</option>
              <option value="year">Yıl Puanı ({selectedYear})</option>
              <option value="month">
                Ay Puanı ({activeMonthLabel} {selectedYear})
              </option>
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {reportScope === "month" && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
              >
                {MONTHS_TR.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Yazdır</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-indigo-200 shadow-sm">
            <div className="text-xs text-slate-500">Genel Puan (Tüm Zamanlar)</div>
            <div className="text-2xl font-bold text-indigo-700 mt-1">
              {generalScore.totalScore} puan
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ham: {generalScore.childScore} • Aile: +
              {generalScore.familyScore}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm">
            <div className="text-xs text-slate-500">{selectedYear} Yılı Puanı</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {yearScore.totalScore} puan
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ham: {yearScore.childScore} • Aile: +{yearScore.familyScore}
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
            <div className="text-xs text-slate-500">
              {activeMonthLabel} {selectedYear} Ay Puanı
            </div>
            <div className="text-2xl font-bold text-amber-700 mt-1">
              {monthScore.totalScore} puan
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ham: {monthScore.childScore} • Aile: +{monthScore.familyScore}
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-base">
              {selectedYear} Yılı Aylık Puan Tablosu (Ocak – Aralık)
            </h3>
            <span className="text-xs text-slate-500">
              Bir aya tıklayarak o ayın puanını seçebilirsin
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {monthlyBreakdown12.map((m) => {
              const isSelected =
                reportScope === "month" && selectedMonth === m.code;
              return (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => {
                    setReportScope("month");
                    setSelectedMonth(m.code);
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    isSelected
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                      : "bg-slate-50/70 hover:bg-indigo-50/60 border-slate-200/80 text-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{m.label}</span>
                    <span
                      className={`text-[10px] ${
                        isSelected ? "text-indigo-100" : "text-slate-400"
                      }`}
                    >
                      {m.childPages} syf
                    </span>
                  </div>
                  <div className="text-base font-bold mt-1">
                    {m.totalScore} puan
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      isSelected ? "text-indigo-100" : "text-slate-500"
                    }`}
                  >
                    Ham {m.childScore} + Aile {m.familyScore}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-gradient-to-r from-indigo-50 via-white to-amber-50 p-5 rounded-2xl border border-indigo-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm text-indigo-950 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Sana Özel Kısa Notlar (Seri & İlerleme)</span>
            </h3>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                readToday
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {readToday ? "Bugün Okuma Yapıldı" : "Bugün Henüz Girilmedi"}
            </span>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
            {feedbackList.map((msg, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>{msg}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-base mb-3">
              Rozetlerim ({earnedCount} / {badges.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {badges.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 rounded-xl border text-left transition ${
                    b.earned
                      ? "bg-amber-50/80 border-amber-200 text-slate-900"
                      : "bg-slate-50 border-slate-200/70 text-slate-400 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <Award
                      className={`w-4 h-4 ${
                        b.earned ? "text-amber-600" : "text-slate-400"
                      }`}
                    />
                    <span className="text-[10px] font-semibold uppercase">
                      {b.earned ? "Açıldı" : "Kilitli"}
                    </span>
                  </div>
                  <div className="text-xs font-bold">{b.title}</div>
                  <div className="text-[11px] mt-0.5">{b.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-base mb-3">Kitap İlerleme Durumum</h3>
            <div className="space-y-3">
              {booksList.map((b, idx) => {
                const pct =
                  b.totalPages > 0
                    ? Math.min(Math.round((b.readPages / b.totalPages) * 100), 100)
                    : 0;
                return (
                  <div
                    key={idx}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50/60"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-slate-800">
                        {b.bookTitle}{" "}
                        <span className="font-normal text-slate-500">
                          ({b.author})
                        </span>
                      </span>
                      <span className="font-bold text-indigo-700">
                        {b.readPages}/{b.totalPages} sayfa (%{pct})
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          b.isCompleted ? "bg-emerald-500" : "bg-indigo-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {b.isCompleted && (
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-emerald-700">
                        <span>Tamamlandı</span>
                        {b.rating ? <span>Puan: {b.rating}/5 ★</span> : null}
                      </div>
                    )}
                    {b.comment && (
                      <p className="text-[11px] italic text-slate-600 mt-1">
                        “{b.comment}”
                      </p>
                    )}
                  </div>
                );
              })}
              {booksList.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-6">
                  Henüz kitap ilerlemesi bulunmuyor.
                </p>
              )}
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
              Aile katkılı kayıt sayısı: <strong>{familyShares.length}</strong>{" "}
- Seçili dönem sınıf sırası:{" "}
              <strong>
                {myRank || "-"} / {ranked.length || "-"}
              </strong>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= ÖĞRETMEN / MÜDÜR / ADMİN RAPORU =================
  const scopeLabelText =
    currentUser.role === "admin"
      ? "Tüm Gruplar / Tüm Okullar"
      : currentUser.role === "school_admin"
      ? "Kendi Okulunuz"
      : `Kendi Sınıfınız (${currentUser.branch || "Şube"})`;

  const scopedStudents = users.filter((u) => {
    if (u.role !== "student") return false;
    if (currentUser.role === "admin") return true;
    if (currentUser.role === "school_admin")
      return u.schoolId === currentUser.schoolId;
    if (currentUser.role === "teacher")
      return (
        u.schoolId === currentUser.schoolId &&
        (!u.teacherId ||
          u.teacherId === currentUser.id ||
          u.branch === currentUser.branch)
      );
    return false;
  });

  const studentScoreRows = scopedStudents.map((st) => {
    const school = schools.find((s) => s.id === st.schoolId);
    const stReadings = allReadings.filter((r) => r.studentId === st.id);
    const generalScore = calculateScoreBreakdown(stReadings);
    const yearScore = calculateScoreBreakdown(stReadings, {
      year: selectedYear,
      month: "all",
    });
    const monthScore = calculateScoreBreakdown(stReadings, {
      year: selectedYear,
      month: selectedMonth,
    });
    const activeScore =
      reportScope === "general"
        ? generalScore
        : reportScope === "year"
        ? yearScore
        : monthScore;

    return {
      id: st.id,
      fullName: st.fullName,
      username: st.username,
      schoolName: school?.name || "-",
      branch: st.branch || "-",
      rawScore: activeScore.childScore,
      familyBonus: activeScore.familyScore,
      withFamilyScore: activeScore.totalScore,
      pages: activeScore.childPages,
      streak: generalScore.streak,
      generalTotal: generalScore.totalScore,
      yearTotal: yearScore.totalScore,
      monthTotal: monthScore.totalScore,
      loginCount: st.loginCount || 0,
      lastLoginAt: formatDateTime(st.lastLoginAt),
    };
  });

  const topByRawScore = [...studentScoreRows].sort(
    (a, b) => b.rawScore - a.rawScore || b.pages - a.pages
  );
  const topByWithFamilyScore = [...studentScoreRows].sort(
    (a, b) => b.withFamilyScore - a.withFamilyScore || b.rawScore - a.rawScore
  );

  const displayedRawList = showAllRaw
    ? topByRawScore
    : topByRawScore.slice(0, 5);
  const displayedWithFamilyList = showAllWithFamily
    ? topByWithFamilyScore
    : topByWithFamilyScore.slice(0, 5);

  const visibleUsers = users.filter((u) => {
    if (u.role === "admin") return false;
    if (currentUser.role === "admin") return true;
    if (currentUser.role === "school_admin")
      return u.schoolId === currentUser.schoolId;
    if (currentUser.role === "teacher")
      return (
        u.role === "student" &&
        u.schoolId === currentUser.schoolId &&
        (!u.teacherId ||
          u.teacherId === currentUser.id ||
          u.branch === currentUser.branch)
      );
    return false;
  });

  const rows = visibleUsers.map((u) => {
    const school = schools.find((s) => s.id === u.schoolId);
    const userReadings = allReadings.filter((r) => r.studentId === u.id);
    const generalScore = calculateScoreBreakdown(userReadings);
    const yearScore = calculateScoreBreakdown(userReadings, {
      year: selectedYear,
      month: "all",
    });
    const monthScore = calculateScoreBreakdown(userReadings, {
      year: selectedYear,
      month: selectedMonth,
    });
    const activeScore =
      reportScope === "general"
        ? generalScore
        : reportScope === "year"
        ? yearScore
        : monthScore;

    return {
      AdSoyad: u.fullName,
      KullaniciAdi: u.username,
      Rol: ROLE_LABELS[u.role] || u.role,
      Okul: school?.name || "-",
      Sube: u.branch || "-",
      HamPuan: activeScore.childScore,
      AileKatki: activeScore.familyScore,
      AileIleBeraberPuan: activeScore.totalScore,
      GenelPuan: generalScore.totalScore,
      YilPuani: yearScore.totalScore,
      AyPuani: monthScore.totalScore,
      OkunanSayfa: activeScore.childPages,
      SeriGun: generalScore.streak,
      ToplamGiris: u.loginCount || 0,
      SonGiris: formatDateTime(u.lastLoginAt),
    };
  });

  const scopedReadings = filterReadingsByPeriod(allReadings, activeFilter);
  const totalPagesInScope = scopedReadings.reduce(
    (s, r) => s + (Number(r.pagesReadToday) || 0),
    0
  );

  const inactiveStudentsCount = studentScoreRows.filter(
    (r) => r.pages === 0
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">
            Puan Raporları ({scopeLabelText})
          </h2>
          <p className="text-xs text-slate-500">
            Aktif dönem: <strong>{activeScopeTitle}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            value={reportScope}
            onChange={(e) => setReportScope(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
          >
            <option value="general">Genel Puan (Tümü)</option>
            <option value="year">Yıl Puanı ({selectedYear})</option>
            <option value="month">
              Ay Puanı ({activeMonthLabel} {selectedYear})
            </option>
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
          >
            {MONTHS_TR.map((m) => (
              <option key={m.code} value={m.code}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => downloadCsv("oku-yorum-puan-rapor.csv", rows)}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV İndir</span>
          </button>

          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Yazdır</span>
          </button>
        </div>
      </div>

      {/* İKİ AYRI SIRALAMA: EN ÇOK HAM PUAN & EN ÇOK AİLE İLE BERABER PUAN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-bold text-base text-indigo-950 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-indigo-600" />
                <span>
                  En Çok Ham Puan ({showAllRaw ? "Tüm Liste" : "İlk 5"})
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                {scopeLabelText} • {activeScopeTitle}
              </p>
            </div>

            {topByRawScore.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllRaw((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-xs font-medium cursor-pointer"
              >
                {showAllRaw ? "İlk 5'i Göster" : "Tümünü Gör"}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {displayedRawList.map((item, idx) => (
              <div
                key={item.id}
                className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="truncate">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {item.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.branch} • {item.pages} sayfa
                      {currentUser.role === "admin" ? ` • ${item.schoolName}` : ""}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-indigo-700">
                    {item.rawScore} puan
                  </div>
                  <div className="text-[10px] text-slate-400">Ham puan</div>
                </div>
              </div>
            ))}
            {displayedRawList.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">
                Bu kapsamda öğrenci bulunmuyor.
              </p>
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-bold text-base text-emerald-950 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-emerald-600" />
                <span>
                  En Çok Aile ile Beraber Puan (
                  {showAllWithFamily ? "Tüm Liste" : "İlk 5"})
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                {scopeLabelText} • {activeScopeTitle}
              </p>
            </div>

            {topByWithFamilyScore.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllWithFamily((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-xs font-medium cursor-pointer"
              >
                {showAllWithFamily ? "İlk 5'i Göster" : "Tümünü Gör"}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {displayedWithFamilyList.map((item, idx) => (
              <div
                key={item.id}
                className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="truncate">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {item.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.branch} • Ham: {item.rawScore} + Aile: +
                      {item.familyBonus}
                      {currentUser.role === "admin" ? ` • ${item.schoolName}` : ""}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-emerald-700">
                    {item.withFamilyScore} puan
                  </div>
                  <div className="text-[10px] text-slate-400">Toplam puan</div>
                </div>
              </div>
            ))}
            {displayedWithFamilyList.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">
                Bu kapsamda öğrenci bulunmuyor.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <StatCard
          label="Kapsamdaki Öğrenci"
          value={studentScoreRows.length}
          icon={Users}
        />
        <StatCard
          label="Toplam Giriş Kaydı"
          value={loginLogs.length}
          icon={Clock}
        />
        <StatCard
          label="Dönem Okunan Sayfa"
          value={totalPagesInScope.toLocaleString("tr-TR")}
          icon={BookOpen}
        />
        <StatCard
          label="0 Sayfa (Dönem)"
          value={inactiveStudentsCount}
          icon={Flame}
        />
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <h3 className="font-bold text-base mb-3">Detaylı Kullanıcı & Puan Tablosu</h3>
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5 rounded-l-xl">Ad Soyad</th>
              <th className="px-3 py-2.5">Rol</th>
              {currentUser.role === "admin" && (
                <th className="px-3 py-2.5">Okul</th>
              )}
              <th className="px-3 py-2.5">Ham Puan</th>
              <th className="px-3 py-2.5">Aile ile Beraber</th>
              <th className="px-3 py-2.5">{selectedYear} Yıl</th>
              <th className="px-3 py-2.5">{activeMonthLabel} Ay</th>
              <th className="px-3 py-2.5 rounded-r-xl">Son Giriş</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, idx) => (
              <tr key={idx} className="hover:bg-slate-50/70">
                <td className="px-3 py-3">
                  <div className="font-semibold">{r.AdSoyad}</div>
                  <div className="text-xs text-slate-400">
                    @{r.KullaniciAdi} • {r.Sube}
                  </div>
                </td>
                <td className="px-3 py-3 text-xs font-medium">{r.Rol}</td>
                {currentUser.role === "admin" && (
                  <td className="px-3 py-3 text-xs">{r.Okul}</td>
                )}
                <td className="px-3 py-3 font-bold text-indigo-700">
                  {r.HamPuan}
                </td>
                <td className="px-3 py-3 font-bold text-emerald-700">
                  {r.AileIleBeraberPuan}
                </td>
                <td className="px-3 py-3 font-semibold text-slate-800">
                  {r.YilPuani}
                </td>
                <td className="px-3 py-3 font-semibold text-amber-700">
                  {r.AyPuani}
                </td>
                <td className="px-3 py-3 text-xs text-slate-600">
                  {r.SonGiris}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-8 text-center text-slate-400 text-sm"
                >
                  Gösterilecek rapor kaydı bulunamadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3.5">
      <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-lg font-bold text-slate-900">{value}</div>
      </div>
    </div>
  );
}

{currentUser.role !== "student" && (() => {
  const activeMonthName =
    MONTHS_TR.find((m) => m.code === selectedMonth)?.label || selectedMonth;

  const monthlyLeaders = visibleUsers
    .filter((u) => u.role === "student")
    .map((st) => {
      const stReadings = allReadings.filter((r) => r.studentId === st.id);
      const mScore = calculateScoreBreakdown(stReadings, {
        year: selectedYear,
        month: selectedMonth,
      });
      return {
        id: st.id,
        fullName: st.fullName,
        branch: st.branch || "-",
        monthScore: mScore.totalScore,
        monthPages: mScore.childPages,
      };
    })
    .filter((item) => item.monthScore > 0)
    .sort((a, b) => b.monthScore - a.monthScore);

  const topLeader = monthlyLeaders[0];
  if (!topLeader) return null;

  return (
    <div className="bg-gradient-to-r from-amber-50 via-yellow-50 to-indigo-50 p-4 rounded-2xl border border-amber-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
          <Trophy className="w-6 h-6" />
        </div>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Ayın Okur Lideri • {activeMonthName} {selectedYear}
          </div>
          <div className="text-base font-bold text-slate-900">
            {topLeader.fullName}{" "}
            <span className="text-xs font-medium text-slate-500">
              ({topLeader.branch})
            </span>
          </div>
        </div>
      </div>

      <div className="text-right">
        <div className="text-lg font-extrabold text-amber-700">
          {topLeader.monthScore} puan
        </div>
        <div className="text-xs text-slate-600">
          {topLeader.monthPages} sayfa ({activeMonthName})
        </div>
      </div>
    </div>
  );
})()}

import React from 'react';

export default function DashboardRouteLoading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5 select-none">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-slate-200/80 rounded-xl" />
          <div className="h-4 w-72 bg-slate-100 rounded-lg" />
        </div>
        <div className="h-10 w-32 bg-slate-200/70 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="h-24 bg-white border border-slate-100 rounded-2xl shadow-2xs" />
        <div className="h-24 bg-white border border-slate-100 rounded-2xl shadow-2xs" />
        <div className="h-24 bg-white border border-slate-100 rounded-2xl shadow-2xs" />
        <div className="h-24 bg-white border border-slate-100 rounded-2xl shadow-2xs" />
      </div>
      <div className="h-[360px] bg-white border border-slate-100 rounded-3xl shadow-2xs" />
    </div>
  );
}

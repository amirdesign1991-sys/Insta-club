import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-dvh flex items-center justify-center bg-[#0B0D14] text-[#F4F5F8] p-6"
        >
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#141824] p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-[#FF3E6C]">خطای غیرمنتظره رخ داد</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              لطفاً صفحه را بازنشانی کنید. در صورت تکرار مشکل، با پشتیبانی اینستا کلاب در ارتباط باشید.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF3E6C] text-white text-sm font-semibold hover:opacity-90 transition cursor-pointer"
            >
              بارگذاری مجدد
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

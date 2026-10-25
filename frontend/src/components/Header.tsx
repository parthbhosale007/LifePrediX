import React from 'react';

export type TabId = 'fleet' | 'drive' | 'analyze' | 'model' | 'drift' | 'data-and-methodology';

interface HeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  asOfDate?: string;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, onTabChange, asOfDate = '31 Mar 2026' }) => {
  const navItems: { id: TabId; label: string }[] = [
    { id: 'fleet', label: 'Fleet' },
    { id: 'drive', label: 'Drive' },
    { id: 'analyze', label: 'Analyze' },
    { id: 'model', label: 'Model' },
    { id: 'drift', label: 'Drift' },
    { id: 'data-and-methodology', label: 'Data and methodology' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-surface border-b border-outline">
      <div className="h-16 max-w-[1440px] mx-auto px-10 flex items-center justify-between">
        <div className="flex items-center gap-10">
          <span
            onClick={() => onTabChange('fleet')}
            className="font-headline text-2xl text-on-surface select-none tracking-normal cursor-pointer"
          >
            LifePredix
          </span>
          <nav className="flex items-center gap-8 h-16">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`h-full flex items-center leading-none transition-colors text-[15px] ${
                    isActive
                      ? 'text-on-surface border-b-[2px] border-on-surface font-medium'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="text-sm text-on-surface-variant select-none">
          Data as of {asOfDate}
        </div>
      </div>
    </header>
  );
};


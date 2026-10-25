import React, { useState, useEffect } from 'react';
import { Header, TabId } from './components/Header';
import { FleetView } from './views/FleetView';
import { DriveView } from './views/DriveView';
import { AnalyzeView } from './views/AnalyzeView';
import { ModelView } from './views/ModelView';
import { DriftView } from './views/DriftView';
import { MethodologyView } from './views/MethodologyView';
import { api } from './api';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('fleet');
  const [selectedSerial, setSelectedSerial] = useState<string>('ZJV25KMN');
  const [threshold, setThreshold] = useState<number>(0.65);
  const [asOfDate, setAsOfDate] = useState<string>('31 Mar 2026');

  useEffect(() => {
    async function initMeta() {
      const meta = await api.getMeta();
      if (meta?.as_of_date) {
        setAsOfDate(meta.as_of_date);
      }
      if (meta?.threshold !== undefined) {
        setThreshold(meta.threshold);
      }
    }
    initMeta();
  }, []);

  const handleSelectDrive = (serial: string) => {
    setSelectedSerial(serial);
    setActiveTab('drive');
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <Header activeTab={activeTab} onTabChange={setActiveTab} asOfDate={asOfDate} />

      <main className="w-full pt-16 bg-surface min-h-screen flex-1">
        <div className="max-w-[1240px] mx-auto px-6 sm:px-10 py-10 bg-surface">
          {activeTab === 'fleet' && (
            <FleetView onSelectDrive={handleSelectDrive} threshold={threshold} />
          )}

          {activeTab === 'drive' && (
            <DriveView
              serial={selectedSerial}
              onBackToFleet={() => setActiveTab('fleet')}
            />
          )}

          {activeTab === 'analyze' && <AnalyzeView />}

          {activeTab === 'model' && (
            <ModelView
              currentThreshold={threshold}
              onThresholdChange={(newThresh) => setThreshold(newThresh)}
            />
          )}

          {activeTab === 'drift' && <DriftView />}

          {activeTab === 'data-and-methodology' && <MethodologyView />}
        </div>
      </main>

      <footer className="border-t border-outline py-6 text-center text-xs text-on-surface-variant bg-surface">
        <div className="max-w-[1240px] mx-auto px-10 flex flex-wrap justify-between items-center gap-4">
          <span>LifePredix Telemetry Intelligence · Real data only (Backblaze Drive Stats)</span>
          <span className="font-mono">v0.1.0 · MIT License</span>
        </div>
      </footer>
    </div>
  );
};

export default App;


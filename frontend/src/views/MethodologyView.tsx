import React from 'react';

export const MethodologyView: React.FC = () => {
  return (
    <div className="flex flex-col w-full max-w-4xl">
      {/* Header */}
      <header className="mb-10 pb-6 border-b border-outline">
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
          Data Provenance, Modeling Methodology, and Operational Limitations
        </h1>
        <p className="text-base sm:text-lg text-on-surface-variant mt-3 leading-relaxed">
          LifePredix predicts which hard drives in a data-center fleet are likely to fail in the next 30 days using real telemetry from Backblaze Drive Stats.
        </p>
      </header>

      {/* Sections */}
      <div className="flex flex-col gap-10 text-sm leading-relaxed text-on-surface">
        {/* Section 1: Real Data Only */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-2xl text-on-surface">1. Real Data Only & Dataset Attribution</h2>
          <p>
            LifePredix is built exclusively on real-world storage hardware telemetry from the public{' '}
            <strong className="text-on-surface font-semibold">Backblaze Hard Drive Test Data</strong> dataset (licensed under MIT).
            There are no synthetic rows, no simulated degradation curves, and no seeded alerts anywhere in the system.
            Any attribute or metric not yet measured or validated on held-out data is explicitly returned as{' '}
            <code className="px-1.5 py-0.5 bg-surface-container-high rounded font-mono text-xs">null</code>, and rendered in the interface as{' '}
            <code className="px-1.5 py-0.5 bg-surface-container-high rounded font-mono text-xs">"--"</code>.
          </p>
          <div className="p-4 bg-surface-container-low border border-outline rounded-[2px] font-mono text-xs">
            <strong>Citation:</strong> Backblaze Drive Stats (https://www.backblaze.com/cloud-storage/resources/hard-drive-test-data).
            Provided under the MIT License.
          </div>
        </section>

        {/* Section 2: Task Formulation */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-2xl text-on-surface">2. The 30-Day Failure Prediction Task</h2>
          <p>
            For any hard drive on day <em className="font-serif">t</em>, the system predicts:
          </p>
          <div className="p-3 bg-surface-container-low border border-outline rounded-[2px] font-mono text-center text-xs">
            P(Drive fails within days t+1 to t+30 | Data up to day t)
          </div>
          <ul className="list-disc list-inside flex flex-col gap-1.5 pl-2 text-on-surface-variant">
            <li>
              <strong className="text-on-surface">Positive label:</strong> The drive has <code className="font-mono text-xs">failure = 1</code> on a day in (t, t+30].
            </li>
            <li>
              <strong className="text-on-surface">Negative label:</strong> The drive remains active on day t+30, or retired after t+30 without a failure flag.
            </li>
            <li>
              <strong className="text-on-surface">Excluded (Censored):</strong> Drives removed from service within 30 days without failure, or drive-days where the 30-day window runs past the end of the dataset.
            </li>
          </ul>
        </section>

        {/* Section 3: Model & Interpretability */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-2xl text-on-surface">3. Model Architecture & Calibration</h2>
          <p>
            The primary classification architecture is <strong className="text-on-surface font-semibold">LightGBM</strong> (Gradient Boosted Decision Trees).
            LightGBM natively handles high class imbalance (~0.7% positive prevalence), supports missing values without zero-imputation, and executes rapidly on standard multi-core CPUs without requiring GPU infrastructure.
          </p>
          <p>
            Raw model probabilities are calibrated on the held-out validation set using isotonic regression to ensure that a score of 0.85 corresponds to an empirical ~85% empirical failure rate.
            Every score is explained using <strong className="text-on-surface font-semibold">SHAP TreeExplainer</strong>, providing storage engineers with the signed marginal impact of each SMART indicator.
          </p>
        </section>

        {/* Section 4: Data Leakage Prevention */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-2xl text-on-surface">4. Data Leakage Prevention</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-surface-container-low border border-outline rounded-[2px]">
              <span className="font-semibold block mb-1 text-xs uppercase tracking-wider text-primary">Temporal Split</span>
              <p className="text-xs text-on-surface-variant">
                Training, validation, and testing partitions are strictly separated by date. No future telemetry is ever visible during training.
              </p>
            </div>
            <div className="p-4 bg-surface-container-low border border-outline rounded-[2px]">
              <span className="font-semibold block mb-1 text-xs uppercase tracking-wider text-primary">Drive Disjointness</span>
              <p className="text-xs text-on-surface-variant">
                A hard drive serial that appears in the training set never appears in the evaluation or test splits, preventing memorization.
              </p>
            </div>
            <div className="p-4 bg-surface-container-low border border-outline rounded-[2px]">
              <span className="font-semibold block mb-1 text-xs uppercase tracking-wider text-primary">Feature Windowing</span>
              <p className="text-xs text-on-surface-variant">
                All SMART rolling statistics (7d and 30d deltas) are computed strictly backwards from day <em className="font-serif">t</em>.
              </p>
            </div>
          </div>
        </section>

        {/* Section 5: Honest Limitations */}
        <section className="flex flex-col gap-3 pb-8">
          <h2 className="font-headline text-2xl text-on-surface">5. Honest Limitations</h2>
          <div className="p-5 bg-surface-container-low border border-outline rounded-[2px] flex flex-col gap-3 text-xs">
            <div className="flex gap-2">
              <span className="text-warning font-bold">1.</span>
              <p>
                <strong className="text-on-surface">Data-center environment:</strong> This system models enterprise hard drives operated in enterprise pod architectures with controlled cooling, vibration mitigation, and 24/7 spin. It does not generalize directly to consumer desktop drives or external enclosures.
              </p>
            </div>
            <div className="flex gap-2">
              <span className="text-warning font-bold">2.</span>
              <p>
                <strong className="text-on-surface">SMART-less failures:</strong> Approximately 20% to 25% of mechanical drive crashes (e.g. sudden spindle seizure or electronics board surge) occur with zero prior SMART degradation. Maximum recall is intrinsically bounded.
              </p>
            </div>
            <div className="flex gap-2">
              <span className="text-warning font-bold">3.</span>
              <p>
                <strong className="text-on-surface">Day-zero infant mortality:</strong> Backblaze telemetry records drives already installed in active pods; infant mortalities that occurred during receiving QA or initial bench testing before pod insertion are unrecorded.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};


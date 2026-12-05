import React from 'react';
import '../../styles/mobile-guard.css';

const MobileGuard = ({ children }) => {
  return (
    <>
      <main className="mobile-guard-overlay" aria-labelledby="mobile-guard-title">
        <div className="mobile-guard-container">
          <img
            src="/assets/images/velo-arc-logo.png"
            alt="Velo Arc"
            className="arc-wordmark mobile-guard-icon"
          />
          <h1 id="mobile-guard-title" className="mobile-guard-title">Open on desktop</h1>
          <p className="mobile-guard-text">
            Use a desktop or laptop to edit, build, and deploy contracts in Velo Arc.
          </p>
        </div>
      </main>
      <div className="mobile-guard-workspace">{children}</div>
    </>
  );
};

export default MobileGuard;

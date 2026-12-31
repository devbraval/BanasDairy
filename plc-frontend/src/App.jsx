import React, { useEffect, useState } from 'react';
import Header from './components/Header';
import { PlcProvider } from './context/PlcContext';
import ConfigPage from './pages/ConfigPage';
import DataEntryPage from './pages/DataEntryPage';
import DayReportPage from './pages/DayReportPage';
import OverviewPage from './pages/OverviewPage';
// import Plant3DPage from './pages/Plant3DPage';

function Shell() {
  const [screen, setScreen] = useState('overview');

  useEffect(() => {
    document.body.classList.toggle('scr', screen !== 'plant');
    return () => document.body.classList.remove('scr');
  }, [screen]);

  return (
    <>
      <Header screen={screen} onNavigate={setScreen} />
      {/* <Plant3DPage active={screen === 'plant'} /> */}
      {screen === 'overview' && <OverviewPage />}
      {screen === 'report' && <DayReportPage active />}
      {screen === 'entry' && (
        <DataEntryPage onGoConfig={() => setScreen('config')} />
      )}
      {screen === 'config' && <ConfigPage />}
    </>
  );
}

export default function App() {
  return (
    <PlcProvider>
      <Shell />
    </PlcProvider>
  );
}

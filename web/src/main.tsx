import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';
import { SessionProvider, useSession } from './session';
import { OpenFormsProvider } from './components/OpenForms';
import { Shell } from './components/Shell';
import { ChooseSpecies, Login } from './pages/Login';
import { AnimalPage, AnimalsList, AppraisalPage, ColorsPage, Home, PasswordPage, RutPage, Search, WhelpPage } from './pages/Arm';
import { BreedingPage, CalcPage, DictionariesPage, HerdList, HistoryPage, SelectionPage, StatusesPage, YoungList } from './pages/Selection';
import { SettingsPage, UserCard, UsersPage } from './pages/Admin';
import type { Subsystem } from '@plem/shared';

function Guard({ sub, children }: { sub: Subsystem; children: React.ReactElement }) {
  const s = useSession();
  return s.can(sub) ? children : <div className="mf"><div className="msg err">Нет доступа к подсистеме для роли «{s.user?.role}»</div></div>;
}

function Root() {
  const s = useSession();
  const [showSql] = useState(() => new URLSearchParams(location.search).has('sql'));
  if (!s.ready) return null;
  if (!s.user) return <Login />;
  if (!s.species) return <ChooseSpecies />;
  return (
    <OpenFormsProvider>
      <Shell showSql={showSql}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/password" element={<PasswordPage />} />
          <Route path="/arm/search" element={<Guard sub="arm"><Search /></Guard>} />
          <Route path="/arm/animals" element={<Guard sub="arm"><AnimalsList /></Guard>} />
          <Route path="/arm/animal/:id" element={<Guard sub="arm"><AnimalPage /></Guard>} />
          <Route path="/arm/animal/:id/rut" element={<Guard sub="arm"><RutPage /></Guard>} />
          <Route path="/arm/animal/:id/whelp" element={<Guard sub="arm"><WhelpPage /></Guard>} />
          <Route path="/arm/animal/:id/colors" element={<Guard sub="arm"><ColorsPage /></Guard>} />
          <Route path="/arm/animal/:id/appraisal" element={<Guard sub="arm"><AppraisalPage /></Guard>} />
          <Route path="/sel/run/:mode" element={<Guard sub="sel"><SelectionPage /></Guard>} />
          <Route path="/sel/herd/:sex" element={<Guard sub="sel"><HerdList /></Guard>} />
          <Route path="/sel/young" element={<Guard sub="sel"><YoungList /></Guard>} />
          <Route path="/sel/calc" element={<Guard sub="sel"><CalcPage /></Guard>} />
          <Route path="/sel/history" element={<Guard sub="sel"><HistoryPage /></Guard>} />
          <Route path="/sel/dictionaries" element={<Guard sub="sel"><DictionariesPage /></Guard>} />
          <Route path="/sel/statuses" element={<Guard sub="sel"><StatusesPage /></Guard>} />
          <Route path="/breed" element={<Guard sub="breed"><BreedingPage /></Guard>} />
          <Route path="/admin/users" element={<Guard sub="admin"><UsersPage /></Guard>} />
          <Route path="/admin/users/:id" element={<Guard sub="admin"><UserCard /></Guard>} />
          <Route path="/admin/settings" element={<Guard sub="admin"><SettingsPage /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </OpenFormsProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter><SessionProvider><Root /></SessionProvider></BrowserRouter>
  </React.StrictMode>,
);

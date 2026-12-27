import Lore from './Lore';
import CharacterCreatingClass from './characterCreate/components/CharacterCreationClass';
import AdminPanel from './AdminPanel';
import Auth from './auth';
// using automatic JSX runtime; explicit React import removed
import * as React from 'react'
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, useParams } from 'react-router-dom';
import MainPage from './mainPage/mainPage';
import Intro from './Intro';
import MasterRoom from './MasterRoom';
import DM from './dm/dm';
import DMRoomRoute from './dm/DMRoomRoute';
import './index.css';
import './utils/toast.css';
import ClassPreview from './modules/ClassPreview';
import CharacterPreview from './modules/CharacterPreview';
import ClassPreviewSkills from './modules/ClassPreviewSkills';
import CharacterCreationClass from './characterCreate/components/CharacterCreationClass';
import { Gallery } from './modules/Gallery';
import Rewind from './rewind/Rewind';
import MainLayout from './characterPage/layouts/MainLayout.tsx';
import CharacterPageEdit from './characterPage/character/CharacterPageEdit.tsx';
import CharacterCreate from './characterCreate/CharacterCreation.tsx';

const LoreMap = React.lazy(() => import('./LoreMap'));

const ClassPreviewPage = () => {
  const { classId } = useParams<{ classId: string }>();
  return <ClassPreview classId={classId || ''} />;
};

const CharacterPreviewPage = () => {
  const { userId, charId } = useParams<{ userId: string; charId: string }>();
  return <CharacterPreview userId={userId || ''} charId={charId || ''} />;
};

const ClassPreviewSkillsPage = () => {
  const { className } = useParams<{ className: string }>();
  return <ClassPreviewSkills className={className || ''} />;
};

const CharacterCreationClassPage = () => {
  return <CharacterCreationClass />;
};

const CharacterCreatePage = () => {
  return <CharacterCreate />;
};

const sheetRoutes = [
  <Route key="index" index />,
  <Route key="character" path="character" />,
  <Route key="character/edit" path="character/edit" element={<CharacterPageEdit />} />,
  <Route key="edit" path="edit" element={<CharacterPageEdit />} />,
  <Route key="inventory" path="inventory" />,
  <Route key="powers" path="powers" />,
  <Route key="abilities" path="abilities" />,
  <Route key="notes" path="notes" />,
];

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainPage />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/auth/magic-link" element={<Auth />} />
        <Route path="/admin-panel" element={<AdminPanel />} />
        <Route path="/profile" element={<MainPage />} />
        <Route path="/intro" element={<Intro />} />
        <Route path="/rewind" element={<Rewind />} />
        <Route path="/master-room" element={<MasterRoom />} />
        <Route path="/dm" element={<DMRoomRoute />}>
          <Route index element={<DM />} />
          <Route path=":userId/:charId" element={<MainLayout master />}>{sheetRoutes}</Route>
        </Route>
        <Route path="/lore" element={<Lore />} />
        <Route path="/lore/books/:bookId" element={<Lore />} />
        <Route path="/lore/map" element={<React.Suspense fallback={<p role="status">Загрузка атласа…</p>}><LoreMap /></React.Suspense>} />
        <Route path="/character/create" element={<CharacterCreatePage />} />
        <Route path="/character/create/class" element={<CharacterCreationClassPage />} />
        <Route path="/character/class" element={<CharacterCreatingClass />} />
        <Route path="/character/module/AbilityMap/:userId/:charId" element={<CharacterPreviewPage />} />
        <Route path="/class/preview/:classId" element={<ClassPreviewPage />} />
        <Route path="/class/preview-skills/:className" element={<ClassPreviewSkillsPage />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/app/:userId/:charId" element={<MainLayout />}>{sheetRoutes}</Route>
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);

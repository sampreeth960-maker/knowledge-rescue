import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider } from "./context/AppContext";
import { ApplicationSettingsPage } from "./pages/ApplicationSettingsPage";
import { ApprenticeAssistantPage } from "./pages/ApprenticeAssistantPage";
import { ApprenticeDashboardPage } from "./pages/ApprenticeDashboardPage";
import { GuideApprovalPage } from "./pages/GuideApprovalPage";
import { GuideDetailPage } from "./pages/GuideDetailPage";
import { GuideEditPage } from "./pages/GuideEditPage";
import { InterviewPage } from "./pages/InterviewPage";
import { LandingPage } from "./pages/LandingPage";
import { LanguageSelectionPage } from "./pages/LanguageSelectionPage";
import { LibraryPage } from "./pages/LibraryPage";
import { MasterDashboardPage } from "./pages/MasterDashboardPage";
import { NewRecordingPage } from "./pages/NewRecordingPage";
import { PdfPreviewPage } from "./pages/PdfPreviewPage";
import { RoleSelectionPage } from "./pages/RoleSelectionPage";
import { TradeSelectionPage } from "./pages/TradeSelectionPage";
import { TranscriptReviewPage } from "./pages/TranscriptReviewPage";
import { VoiceSettingsPage } from "./pages/VoiceSettingsPage";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/role" element={<RoleSelectionPage />} />
      <Route path="/trade" element={<TradeSelectionPage />} />
      <Route path="/language" element={<LanguageSelectionPage />} />

      <Route path="/master" element={<MasterDashboardPage />} />
      <Route path="/master/record" element={<NewRecordingPage />} />
      <Route path="/master/interview" element={<InterviewPage />} />
      <Route path="/master/transcript" element={<TranscriptReviewPage />} />
      <Route path="/master/guide/:id" element={<GuideDetailPage />} />
      <Route path="/master/guide/:id/edit" element={<GuideEditPage />} />
      <Route path="/master/guide/:id/approve" element={<GuideApprovalPage />} />

      <Route path="/pdf/:id" element={<PdfPreviewPage />} />
      <Route path="/library" element={<LibraryPage />} />

      <Route path="/apprentice" element={<ApprenticeDashboardPage />} />
      <Route path="/apprentice/assistant" element={<ApprenticeAssistantPage />} />

      <Route path="/settings/voice" element={<VoiceSettingsPage />} />
      <Route path="/settings/application" element={<ApplicationSettingsPage />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;

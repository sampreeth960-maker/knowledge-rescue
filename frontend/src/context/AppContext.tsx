import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  apiClient,
  DiagnosticsPayload,
  LanguageProfile,
  TradeProfile,
  WorkerProfile,
  WorkshopProfile,
} from "../api/client";

export type AppRoleMode = "master" | "apprentice";

export interface VoiceSettingsState {
  masterSpeed: number;
  apprenticeSpeed: number;
  masterPitch: number;
  apprenticePitch: number;
  pitch: number;
  preferredVoiceURI: string;
}

const DEFAULT_VOICE_SETTINGS: VoiceSettingsState = {
  masterSpeed: 0.95,
  apprenticeSpeed: 0.85,
  masterPitch: 0.95,
  apprenticePitch: 1.05,
  pitch: 1.0,
  preferredVoiceURI: "",
};

interface AppContextValue {
  loading: boolean;
  error: string | null;
  notification: string | null;
  setNotification: (msg: string | null) => void;
  roleMode: AppRoleMode;
  setRoleMode: (role: AppRoleMode) => void;
  selectedTradeSlug: string;
  setSelectedTradeSlug: (slug: string) => void;
  selectedLanguageCode: string;
  setSelectedLanguageCode: (code: string) => void;
  activeWorkerId: number | null;
  setActiveWorkerId: (id: number | null) => void;
  activeSessionId: number | null;
  setActiveSessionId: (id: number | null) => void;
  voiceSettings: VoiceSettingsState;
  setVoiceSettings: (next: VoiceSettingsState) => void;
  resetVoiceSettings: () => void;
  trades: TradeProfile[];
  languages: LanguageProfile[];
  workshops: WorkshopProfile[];
  workers: WorkerProfile[];
  diagnostics: DiagnosticsPayload | null;
  activeTrade: TradeProfile | undefined;
  activeWorker: WorkerProfile | undefined;
  refreshFoundationData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const [roleMode, setRoleModeState] = useState<AppRoleMode>("master");
  const [selectedTradeSlug, setSelectedTradeSlugState] = useState<string>("motorcycle-mechanics");
  const [selectedLanguageCode, setSelectedLanguageCodeState] = useState<string>("en");
  const [activeWorkerId, setActiveWorkerId] = useState<number | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettingsState>(DEFAULT_VOICE_SETTINGS);

  const [trades, setTrades] = useState<TradeProfile[]>([]);
  const [languages, setLanguages] = useState<LanguageProfile[]>([]);
  const [workshops, setWorkshops] = useState<WorkshopProfile[]>([]);
  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsPayload | null>(null);

  const refreshFoundationData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tradeList, langList, workshopList, workerList, diag] = await Promise.all([
        apiClient.getTrades(),
        apiClient.getLanguages(),
        apiClient.getWorkshops(),
        apiClient.getWorkers(),
        apiClient.getDiagnostics(),
      ]);
      setTrades(tradeList);
      setLanguages(langList);
      setWorkshops(workshopList);
      setWorkers(workerList);
      setDiagnostics(diag);

      setActiveWorkerId((prev) => {
        if (prev !== null && workerList.some((w) => w.id === prev)) {
          return prev;
        }
        return workerList[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Knowledge Rescue data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFoundationData();
  }, [refreshFoundationData]);

  const setRoleMode = useCallback(
    (nextRole: AppRoleMode) => {
      setRoleModeState(nextRole);
      const matchingWorker = workers.find((w) =>
        nextRole === "apprentice"
          ? w.role.includes("apprentice")
          : !w.role.includes("apprentice")
      );
      if (matchingWorker) {
        setActiveWorkerId(matchingWorker.id);
      }
    },
    [workers]
  );

  const setSelectedTradeSlug = useCallback(
    (slug: string) => {
      setSelectedTradeSlugState(slug);
      const trade = trades.find((t) => t.slug === slug);
      if (trade) {
        const matchingWorker = workers.find(
          (w) =>
            w.trade_id === trade.id &&
            (roleMode === "apprentice"
              ? w.role.includes("apprentice")
              : !w.role.includes("apprentice"))
        );
        if (matchingWorker) {
          setActiveWorkerId(matchingWorker.id);
        }
      }
    },
    [trades, workers, roleMode]
  );

  const setSelectedLanguageCode = useCallback((code: string) => {
    setSelectedLanguageCodeState(code);
  }, []);

  const resetVoiceSettings = useCallback(() => {
    setVoiceSettings(DEFAULT_VOICE_SETTINGS);
  }, []);

  const activeTrade = useMemo(
    () => trades.find((t) => t.slug === selectedTradeSlug) ?? trades[0],
    [trades, selectedTradeSlug]
  );

  const activeWorker = useMemo(
    () => workers.find((w) => w.id === activeWorkerId) ?? workers[0],
    [workers, activeWorkerId]
  );

  const value: AppContextValue = {
    loading,
    error,
    notification,
    setNotification,
    roleMode,
    setRoleMode,
    selectedTradeSlug,
    setSelectedTradeSlug,
    selectedLanguageCode,
    setSelectedLanguageCode,
    activeWorkerId,
    setActiveWorkerId,
    activeSessionId,
    setActiveSessionId,
    voiceSettings,
    setVoiceSettings,
    resetVoiceSettings,
    trades,
    languages,
    workshops,
    workers,
    diagnostics,
    activeTrade,
    activeWorker,
    refreshFoundationData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider.");
  }
  return ctx;
}

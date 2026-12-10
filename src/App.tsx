import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Building2, Cloud, FileText, LogIn, LogOut, Plus, Share2, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  AssessmentSheet,
  CenterRecord,
  CourseLevel,
  GroupCount,
  LineId,
  SchoolLinesConfig,
  TrimesterId,
} from './types/pacbal';
import {
  ACADEMIC_YEARS,
  COURSE_LABELS,
  COURSE_TRIMESTER_METRICS,
  DEFAULT_BAREMS,
  getLinesForCount,
  TRIMESTER_IDS,
  TRIMESTER_LABELS,
  TRIMESTER_SHORT,
} from './data/pacbalBarems';
import { createSampleDataset, createStarterFirestoreSeed } from './data/sampleData';
import { combineSheetsStudents, computeSheetSummary, createEmptyStudents } from './utils/pacbalStats';
import { exportPacbalReportToPdf } from './utils/pdfExporter';
import {
  clearUrlMode,
  generateCentreId,
  getCentreBookmarkUrl,
  loadCenterFromLocalStorage,
  readUrlMode,
  saveCenterToLocalStorage,
  setUrlCentreId,
} from './utils/centerWorkspace';
import {
  auth,
  createCenterWorkspace,
  deleteCenterWorkspace,
  getCachedGmailToken,
  loadCenterAssessments,
  loadCentersForSchoolEmail,
  loadCenterWorkspace,
  loadManagedCenters,
  loadUserAssessments,
  loadUserWorkspace,
  saveAssessmentSheet,
  saveCenterAssessmentSheet,
  saveUserWorkspace,
  seedSampleBatchToFirestore,
  sendInviteEmailViaGmail,
  signInWithGmailPermission,
  signInWithGoogle,
  signOutUser,
  updateCenterWorkspaceConfig,
} from './firebase';
import { SpreadsheetEntry } from './components/SpreadsheetEntry';
import { ChartsDashboard } from './components/ChartsDashboard';
import { InterannualComparison } from './components/InterannualComparison';
import { BaremsSettings } from './components/BaremsSettings';
import { CourseSetupWizard } from './components/CourseSetupWizard';
import { InviteCenterPrefill, ShareCenterModal } from './components/ShareCenterModal';
import { CentersDirectory } from './components/CentersDirectory';

type TabId = 'settings' | 'entry' | 'charts' | 'interannual' | 'centers';

const COORDINATOR_EMAIL = 'e3990103@xtec.cat';

const DEFAULT_SCHOOL_CONFIG: SchoolLinesConfig = {
  schoolName: 'Escola Sant Jordi',
  defaultLinesMode: '2',
  p5Lines: 2,
  r1Lines: 2,
  r2Lines: 2,
};

function getCourseCountFromConfig(cfg: SchoolLinesConfig, course: CourseLevel): GroupCount {
  if (course === 'I5') return cfg.p5Lines;
  if (course === '1r') return cfg.r1Lines;
  return cfg.r2Lines;
}

export default function App() {
  const initialBoot = useMemo(() => {
    const mode = readUrlMode();
    const stored = mode.centreId ? loadCenterFromLocalStorage(mode.centreId) : null;
    return { mode, stored };
  }, []);

  const [activeTab, setActiveTab] = useState<TabId>('charts');
  const [showSetupWizard, setShowSetupWizard] = useState<boolean>(() => !initialBoot.stored);
  const [isNewCenterFlow, setIsNewCenterFlow] = useState<boolean>(() => initialBoot.mode.isNewCentreOnboarding);
  const [activeCentreId, setActiveCentreId] = useState<string | null>(() =>
    initialBoot.mode.centreId || (initialBoot.stored ? initialBoot.stored.centreId : null)
  );

  // Auth & Cloud State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [isLoadingCenters, setIsLoadingCenters] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Multi-Center Cloud State
  const [managedCenters, setManagedCenters] = useState<CenterRecord[]>([]);
  const [activeCloudCenter, setActiveCloudCenter] = useState<CenterRecord | null>(null);

  // Domain State
  const [schoolConfig, setSchoolConfig] = useState<SchoolLinesConfig>(() => {
    if (initialBoot.stored) return initialBoot.stored.schoolConfig;
    if (initialBoot.mode.isNewCentreOnboarding || initialBoot.mode.centreId) {
      return {
        schoolName: '',
        defaultLinesMode: '2',
        p5Lines: 2,
        r1Lines: 2,
        r2Lines: 2,
      };
    }
    return DEFAULT_SCHOOL_CONFIG;
  });
  const barems = DEFAULT_BAREMS;
  const [sheets, setSheets] = useState<AssessmentSheet[]>(() => {
    if (initialBoot.stored) return initialBoot.stored.sheets;
    if (initialBoot.mode.isNewCentreOnboarding || initialBoot.mode.centreId) return [];
    return createSampleDataset(DEFAULT_SCHOOL_CONFIG.schoolName);
  });
  const [customYears, setCustomYears] = useState<string[]>(() =>
    initialBoot.stored?.customYears?.length ? initialBoot.stored.customYears : ACADEMIC_YEARS.slice(0, 3)
  );

  // Filter State
  const [academicYear, setAcademicYear] = useState<string>(() =>
    initialBoot.stored?.academicYear || '2025-2026'
  );
  const [selectedCourse, setSelectedCourse] = useState<CourseLevel | 'ALL'>('I5');
  const [selectedLine, setSelectedLine] = useState<LineId | 'ALL'>('A');
  const [selectedTrimester, setSelectedTrimester] = useState<TrimesterId>('T3');

  // Modals State
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [invitePrefill, setInvitePrefill] = useState<InviteCenterPrefill | null>(null);
  const [pdfIncludeRoster, setPdfIncludeRoster] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Auto-save independent local center copy whenever data changes (when not signed into cloud)
  useEffect(() => {
    if (user || !activeCentreId || isNewCenterFlow) return;
    saveCenterToLocalStorage({
      centreId: activeCentreId,
      schoolConfig,
      academicYear,
      customYears,
      sheets,
      updatedAt: new Date().toISOString(),
    });
  }, [user, activeCentreId, isNewCenterFlow, schoolConfig, academicYear, customYears, sheets]);

  const enterCenterRecord = async (center: CenterRecord) => {
    setIsLoadingCloud(true);
    try {
      const centerSheets = await loadCenterAssessments(center.centreId);
      setActiveCloudCenter(center);
      setActiveCentreId(center.centreId);
      setUrlCentreId(center.centreId);
      setSchoolConfig({
        schoolName: center.schoolName,
        defaultLinesMode: center.defaultLinesMode,
        p5Lines: center.p5Lines,
        r1Lines: center.r1Lines,
        r2Lines: center.r2Lines,
      });
      setSheets(centerSheets);
      const yrs = Array.from(
        new Set([...ACADEMIC_YEARS.slice(0, 3), ...centerSheets.map((s) => s.academicYear)])
      ).sort();
      setCustomYears(yrs);
      setAcademicYear(yrs[yrs.length - 1]);
      setIsNewCenterFlow(false);
      if (centerSheets.length === 0) {
        setShowSetupWizard(true);
      } else {
        setShowSetupWizard(false);
        setActiveTab('charts');
      }
    } catch (err) {
      console.error(err);
      showNotice('No s’han pogut carregar les dades d’aquest centre.');
    } finally {
      setIsLoadingCloud(false);
    }
  };

  // Load user's Firestore data + managed centers when authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setManagedCenters([]);
      setActiveCloudCenter(null);
      return;
    }
    let cancelled = false;
    const loadCloud = async () => {
      setIsLoadingCloud(true);
      setIsLoadingCenters(true);
      try {
        const [workspace, cloudSheets, coordinatorCenters] = await Promise.all([
          loadUserWorkspace(user.uid),
          loadUserAssessments(user.uid),
          loadManagedCenters(user.uid),
        ]);
        if (cancelled) return;

        setManagedCenters(coordinatorCenters);
        setIsLoadingCenters(false);

        const urlCentreId = initialBoot.mode.centreId;
        if (urlCentreId) {
          try {
            const targetCenter = await loadCenterWorkspace(urlCentreId);
            if (!cancelled && targetCenter) {
              const centerSheets = await loadCenterAssessments(targetCenter.centreId);
              if (cancelled) return;
              setActiveCloudCenter(targetCenter);
              setActiveCentreId(targetCenter.centreId);
              setSchoolConfig({
                schoolName: targetCenter.schoolName,
                defaultLinesMode: targetCenter.defaultLinesMode,
                p5Lines: targetCenter.p5Lines,
                r1Lines: targetCenter.r1Lines,
                r2Lines: targetCenter.r2Lines,
              });
              setSheets(centerSheets);
              const yrs = Array.from(
                new Set([...ACADEMIC_YEARS.slice(0, 3), ...centerSheets.map((s) => s.academicYear)])
              ).sort();
              setCustomYears(yrs);
              setAcademicYear(yrs[yrs.length - 1]);
              setShowSetupWizard(centerSheets.length === 0);
              return;
            }
          } catch {
            // Permission denied or center belongs to another email
            showNotice(
              `Has iniciat sessió amb ${user.email}, però aquest enllaç pertany a un altre centre o correu convidat.`
            );
          }
        }

        // If invited school signed in without ?centre= param, check if their email matches a single invited center
        const isCoordinator =
          user.email?.toLowerCase() === COORDINATOR_EMAIL || coordinatorCenters.length > 0;
        if (!isCoordinator && user.email) {
          const invitedForEmail = await loadCentersForSchoolEmail(user.email);
          if (!cancelled && invitedForEmail.length > 0) {
            const firstMatch = invitedForEmail[0];
            const centerSheets = await loadCenterAssessments(firstMatch.centreId);
            if (cancelled) return;
            setActiveCloudCenter(firstMatch);
            setActiveCentreId(firstMatch.centreId);
            setUrlCentreId(firstMatch.centreId);
            setSchoolConfig({
              schoolName: firstMatch.schoolName,
              defaultLinesMode: firstMatch.defaultLinesMode,
              p5Lines: firstMatch.p5Lines,
              r1Lines: firstMatch.r1Lines,
              r2Lines: firstMatch.r2Lines,
            });
            setSheets(centerSheets);
            setShowSetupWizard(centerSheets.length === 0);
            return;
          }
        }

        if (isNewCenterFlow) {
          setIsLoadingCloud(false);
          return;
        }

        if (workspace) {
          setSchoolConfig(workspace);
        }
        if (cloudSheets.length > 0) {
          setSheets(cloudSheets);
          const yrs = Array.from(
            new Set([...ACADEMIC_YEARS.slice(0, 3), ...cloudSheets.map((s) => s.academicYear)])
          ).sort();
          setCustomYears(yrs);
          setAcademicYear(yrs[yrs.length - 1]);
          setShowSetupWizard(false);
        } else if (workspace) {
          setSheets([]);
          setShowSetupWizard(false);
        } else if (!activeCentreId) {
          setSheets([]);
          setShowSetupWizard(true);
        }
      } catch (err) {
        console.error(err);
        showNotice('Error en carregar les dades del núvol.');
      } finally {
        if (!cancelled) {
          setIsLoadingCloud(false);
          setIsLoadingCenters(false);
        }
      }
    };
    loadCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Derived helpers: enabled courses & line count
  const getCourseLineCount = (course: CourseLevel): GroupCount => getCourseCountFromConfig(schoolConfig, course);

  const enabledCourses = useMemo(
    () => (['I5', '1r', '2n'] as CourseLevel[]).filter((c) => getCourseCountFromConfig(schoolConfig, c) > 0),
    [schoolConfig]
  );

  // Ensure selectedCourse and selectedLine remain valid for current course & tab
  useEffect(() => {
    const fallbackCourse: CourseLevel = enabledCourses[0] || 'I5';
    const effectiveCourse: CourseLevel =
      selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0 ? fallbackCourse : selectedCourse;
    const allowedLines = getLinesForCount(getCourseLineCount(effectiveCourse));

    if (activeTab === 'entry') {
      if (selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0) {
        setSelectedCourse(fallbackCourse);
      }
      if (selectedLine === 'ALL' || !allowedLines.includes(selectedLine)) {
        setSelectedLine(allowedLines[0] || 'A');
      }
    } else if (activeTab !== 'centers') {
      if (selectedCourse !== 'ALL' && getCourseLineCount(selectedCourse) === 0) {
        setSelectedCourse(fallbackCourse);
      }
      if (selectedLine === 'ALL' && allowedLines.length <= 1) {
        setSelectedLine(allowedLines[0] || 'A');
      } else if (selectedLine !== 'ALL' && !allowedLines.includes(selectedLine)) {
        setSelectedLine(allowedLines.length > 1 ? 'ALL' : allowedLines[0] || 'A');
      }
    }
  }, [activeTab, selectedCourse, selectedLine, schoolConfig, enabledCourses]);

  const availableYears = useMemo(() => {
    const fromSheets = sheets.map((s) => s.academicYear);
    return Array.from(new Set([...customYears, ...fromSheets])).sort();
  }, [customYears, sheets]);

  // Active Sheet for SpreadsheetEntry
  const activeEntryCourse: CourseLevel =
    selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0
      ? enabledCourses[0] || 'I5'
      : selectedCourse;
  const activeAllowedLines = getLinesForCount(getCourseLineCount(activeEntryCourse));
  const activeEntryLine: LineId =
    selectedLine !== 'ALL' && activeAllowedLines.includes(selectedLine)
      ? selectedLine
      : activeAllowedLines[0] || 'A';

  const activeSheet: AssessmentSheet = useMemo(() => {
    const found = sheets.find(
      (s) =>
        s.academicYear === academicYear &&
        s.course === activeEntryCourse &&
        s.line === activeEntryLine &&
        s.trimester === selectedTrimester
    );
    if (found) return found;
    return {
      id: `draft_${academicYear}_${activeEntryCourse}_${activeEntryLine}_${selectedTrimester}`,
      ownerId: user?.uid || 'local_demo',
      academicYear,
      schoolName: schoolConfig.schoolName,
      course: activeEntryCourse,
      line: activeEntryLine,
      trimester: selectedTrimester,
      assessmentDate: new Date().toISOString().slice(0, 10),
      students: createEmptyStudents(25),
    };
  }, [sheets, academicYear, activeEntryCourse, activeEntryLine, selectedTrimester, user, schoolConfig.schoolName]);

  const handleGenerateWorkspace = async (
    config: SchoolLinesConfig,
    targetYear: string,
    loadSampleData: boolean
  ) => {
    setSchoolConfig(config);
    setAcademicYear(targetYear);
    const nextYears = customYears.includes(targetYear) ? customYears : [...customYears, targetYear].sort();
    setCustomYears(nextYears);

    const nextEnabledCourses = (['I5', '1r', '2n'] as CourseLevel[]).filter(
      (c) => getCourseCountFromConfig(config, c) > 0
    );
    const firstCourse = nextEnabledCourses[0] || 'I5';
    const firstAllowedLines = getLinesForCount(getCourseCountFromConfig(config, firstCourse));

    let nextSheets: AssessmentSheet[];

    if (loadSampleData) {
      const allSample = createSampleDataset(config.schoolName).filter((s) => {
        const lines = getLinesForCount(getCourseCountFromConfig(config, s.course));
        return lines.includes(s.line);
      });

      const hasTargetYear = allSample.some((s) => s.academicYear === targetYear);
      if (!hasTargetYear) {
        const startYear = Number(targetYear.split('-')[0]) || 2025;
        nextEnabledCourses.forEach((course) => {
          const lines = getLinesForCount(getCourseCountFromConfig(config, course));
          lines.forEach((line) => {
            TRIMESTER_IDS.forEach((tri) => {
              allSample.push({
                id: `local_${targetYear}_${course}_${line}_${tri}`,
                ownerId: user?.uid || 'local_demo',
                academicYear: targetYear,
                schoolName: config.schoolName,
                course,
                line,
                trimester: tri,
                assessmentDate: tri === 'T1' ? `${startYear}-10-18` : `${startYear + 1}-05-28`,
                students: createEmptyStudents(25),
              });
            });
          });
        });
      }

      nextSheets = allSample;
      setSheets(nextSheets);
      setSelectedCourse(nextEnabledCourses.length > 1 ? 'ALL' : firstCourse);
      setSelectedLine(firstAllowedLines.length > 1 ? 'ALL' : firstAllowedLines[0] || 'A');
      setSelectedTrimester('T3');
      setActiveTab('charts');
    } else {
      const startYear = Number(targetYear.split('-')[0]) || 2025;
      const generatedSheets: AssessmentSheet[] = [];
      nextEnabledCourses.forEach((course) => {
        const lines = getLinesForCount(getCourseCountFromConfig(config, course));
        lines.forEach((line) => {
          TRIMESTER_IDS.forEach((tri) => {
            generatedSheets.push({
              id: `draft_${targetYear}_${course}_${line}_${tri}`,
              ownerId: user?.uid || 'local_demo',
              academicYear: targetYear,
              schoolName: config.schoolName,
              course,
              line,
              trimester: tri,
              assessmentDate: tri === 'T1' ? `${startYear}-10-18` : `${startYear + 1}-05-28`,
              students: createEmptyStudents(25),
            });
          });
        });
      });

      if (!user) {
        nextSheets = generatedSheets;
      } else {
        const existingKeys = new Set(
          sheets.map((s) => `${s.academicYear}_${s.course}_${s.line}_${s.trimester}`)
        );
        const merged = [...sheets];
        generatedSheets.forEach((gs) => {
          const key = `${gs.academicYear}_${gs.course}_${gs.line}_${gs.trimester}`;
          if (!existingKeys.has(key)) merged.push(gs);
        });
        nextSheets = merged;
      }

      setSheets(nextSheets);
      setSelectedCourse(firstCourse);
      setSelectedLine(firstAllowedLines[0] || 'A');
      setSelectedTrimester('T1');
      setActiveTab('entry');
    }

    if (!user) {
      const nextCentreId = !isNewCenterFlow && activeCentreId ? activeCentreId : generateCentreId();
      setActiveCentreId(nextCentreId);
      setUrlCentreId(nextCentreId);
      saveCenterToLocalStorage({
        centreId: nextCentreId,
        schoolConfig: config,
        academicYear: targetYear,
        customYears: nextYears,
        sheets: nextSheets,
        updatedAt: new Date().toISOString(),
      });
    } else if (activeCloudCenter) {
      try {
        const isCoord = activeCloudCenter.coordinatorId === user.uid;
        await updateCenterWorkspaceConfig({
          centreId: activeCloudCenter.centreId,
          isCoordinator: isCoord,
          config,
        });
        setActiveCloudCenter((curr) => (curr ? { ...curr, ...config } : curr));
        setManagedCenters((prev) =>
          prev.map((c) => (c.centreId === activeCloudCenter.centreId ? { ...c, ...config } : c))
        );
      } catch (err) {
        console.error(err);
      }
    } else {
      try {
        await saveUserWorkspace(user.uid, config);
      } catch (err) {
        console.error(err);
      }
    }

    setIsNewCenterFlow(false);
    setShowSetupWizard(false);
    showNotice('Còpia independent generada segons els cursos i grups del centre.');
  };

  const handleUpdateSheet = (updated: AssessmentSheet) => {
    setSheets((prev) => {
      const idx = prev.findIndex(
        (s) =>
          s.academicYear === updated.academicYear &&
          s.course === updated.course &&
          s.line === updated.line &&
          s.trimester === updated.trimester
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [...prev, updated];
    });
  };

  const handleSaveSheetToCloud = async (sheet: AssessmentSheet) => {
    if (!user) return;
    setIsSaving(true);
    try {
      if (activeCloudCenter) {
        const isCoord = activeCloudCenter.coordinatorId === user.uid;
        await updateCenterWorkspaceConfig({
          centreId: activeCloudCenter.centreId,
          isCoordinator: isCoord,
          config: schoolConfig,
        });
        await saveCenterAssessmentSheet(user.uid, activeCloudCenter.centreId, {
          ...sheet,
          schoolName: schoolConfig.schoolName,
        });
      } else {
        await saveUserWorkspace(user.uid, schoolConfig);
        await saveAssessmentSheet(user.uid, { ...sheet, schoolName: schoolConfig.schoolName });
      }
      showNotice('Full desat correctament al núvol.');
    } catch (err) {
      console.error(err);
      showNotice('No s’ha pogut desar el full al núvol.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSettingsToCloud = async (configToSave: SchoolLinesConfig = schoolConfig) => {
    setSchoolConfig(configToSave);
    if (!user) return;
    setIsSaving(true);
    try {
      if (activeCloudCenter) {
        const isCoord = activeCloudCenter.coordinatorId === user.uid;
        await updateCenterWorkspaceConfig({
          centreId: activeCloudCenter.centreId,
          isCoordinator: isCoord,
          config: configToSave,
        });
        setActiveCloudCenter((curr) => (curr ? { ...curr, ...configToSave } : curr));
        setManagedCenters((prev) =>
          prev.map((c) => (c.centreId === activeCloudCenter.centreId ? { ...c, ...configToSave } : c))
        );
      } else {
        await saveUserWorkspace(user.uid, configToSave);
      }
      showNotice('Configuració del centre i grups desada al núvol.');
    } catch (err) {
      console.error(err);
      showNotice('Error en desar la configuració.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendCenterInvite = async (params: {
    centreId: string;
    schoolName: string;
    schoolEmail: string;
    isExistingCenter: boolean;
    customBaseUrl: string;
  }): Promise<{ centreId: string; centerUrl: string }> => {
    setIsSendingInvite(true);
    try {
      let activeUser = user;
      let token = getCachedGmailToken();
      if (!activeUser || !token) {
        const authRes = await signInWithGmailPermission();
        activeUser = authRes.user;
        token = authRes.accessToken;
      }

      const centerUrl = getCentreBookmarkUrl(params.centreId, params.customBaseUrl);
      const inviteTimestamp = new Date().toISOString();

      let savedCenter: CenterRecord;
      if (params.isExistingCenter) {
        const existing = managedCenters.find((c) => c.centreId === params.centreId);
        const cfg: SchoolLinesConfig = existing
          ? {
              schoolName: params.schoolName,
              defaultLinesMode: existing.defaultLinesMode,
              p5Lines: existing.p5Lines,
              r1Lines: existing.r1Lines,
              r2Lines: existing.r2Lines,
            }
          : { ...DEFAULT_SCHOOL_CONFIG, schoolName: params.schoolName };
        await updateCenterWorkspaceConfig({
          centreId: params.centreId,
          isCoordinator: true,
          config: cfg,
          schoolEmail: params.schoolEmail,
          inviteSentAt: inviteTimestamp,
        });
        savedCenter = {
          ...(existing || {
            centreId: params.centreId,
            coordinatorId: activeUser.uid,
            coordinatorEmail: activeUser.email || '',
            ...cfg,
          }),
          schoolName: params.schoolName,
          schoolEmail: params.schoolEmail,
          inviteSentAt: inviteTimestamp,
        };
      } else {
        savedCenter = await createCenterWorkspace({
          centreId: params.centreId,
          coordinatorUid: activeUser.uid,
          coordinatorEmail: activeUser.email || '',
          schoolName: params.schoolName,
          schoolEmail: params.schoolEmail,
          config: {
            schoolName: params.schoolName,
            defaultLinesMode: '2',
            p5Lines: 2,
            r1Lines: 2,
            r2Lines: 2,
          },
          inviteSentAt: inviteTimestamp,
        });
      }

      await sendInviteEmailViaGmail({
        accessToken: token,
        toEmail: params.schoolEmail,
        schoolName: params.schoolName,
        centerUrl,
      });

      setManagedCenters((prev) => {
        const filtered = prev.filter((c) => c.centreId !== savedCenter.centreId);
        return [...filtered, savedCenter].sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'ca'));
      });
      showNotice(`Invitació enviada per Gmail a ${params.schoolEmail}.`);
      return { centreId: params.centreId, centerUrl };
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleExitCenterContext = async () => {
    setActiveCloudCenter(null);
    setActiveCentreId(null);
    clearUrlMode();
    if (user) {
      setIsLoadingCloud(true);
      try {
        const [workspace, cloudSheets] = await Promise.all([
          loadUserWorkspace(user.uid),
          loadUserAssessments(user.uid),
        ]);
        if (workspace) setSchoolConfig(workspace);
        setSheets(cloudSheets);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoadingCloud(false);
      }
    }
    setShowSetupWizard(false);
    setActiveTab('centers');
  };

  const handleDeleteCenter = async (centreId: string) => {
    try {
      await deleteCenterWorkspace(centreId);
      setManagedCenters((prev) => prev.filter((c) => c.centreId !== centreId));
      if (activeCloudCenter?.centreId === centreId) {
        await handleExitCenterContext();
      }
      showNotice('Centre eliminat de la llista.');
    } catch (err) {
      console.error(err);
      showNotice('No s’ha pogut eliminar el centre.');
    }
  };

  const handleSeedCloudDemo = async () => {
    if (!user) {
      setSheets(createSampleDataset(schoolConfig.schoolName));
      showNotice('Dades de mostra carregades en local.');
      return;
    }
    setIsSaving(true);
    try {
      const starter = createStarterFirestoreSeed(schoolConfig.schoolName);
      await saveUserWorkspace(user.uid, schoolConfig);
      await seedSampleBatchToFirestore(user.uid, starter);
      const reloaded = await loadUserAssessments(user.uid);
      setSheets(reloaded);
      showNotice('S’han importat 9 fulls d’exemple (2023–2026) al teu espai.');
    } catch (err) {
      console.error(err);
      showNotice('No s’han pogut importar les dades d’exemple.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAcademicYear = () => {
    const latest = availableYears[availableYears.length - 1] || '2025-2026';
    const start = Number(latest.split('-')[0]) + 1;
    const nextYear = `${start}-${start + 1}`;
    if (!customYears.includes(nextYear)) {
      setCustomYears((prev) => [...prev, nextYear].sort());
    }
    setAcademicYear(nextYear);
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      const fallbackCourse: CourseLevel = enabledCourses[0] || 'I5';
      const courseForSummary: CourseLevel =
        selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0 ? fallbackCourse : selectedCourse;
      const allowedLines = getLinesForCount(getCourseLineCount(courseForSummary));
      const filteredSheets = sheets.filter(
        (s) =>
          s.academicYear === academicYear &&
          s.course === courseForSummary &&
          s.trimester === selectedTrimester &&
          allowedLines.includes(s.line) &&
          (selectedLine === 'ALL' || s.line === selectedLine)
      );
      const combined = combineSheetsStudents(filteredSheets);
      const summary = computeSheetSummary(combined, courseForSummary, selectedTrimester, barems);

      const indicatorKeys = COURSE_TRIMESTER_METRICS[courseForSummary][selectedTrimester];
      const chartIds =
        activeTab === 'charts'
          ? [
              ...indicatorKeys.map((k) => `chart-indicator-${k}`),
              'chart-pacbal-grouped',
              'chart-trimester-pacbal',
              'chart-school-courses-summary',
            ]
          : activeTab === 'interannual'
          ? [
              'chart-interannual-pacbal',
              'chart-interannual-normatiu-trend',
              'chart-interannual-tiers',
            ]
          : [
              ...indicatorKeys.map((k) => `pdf-chart-indicator-${k}`),
              'pdf-chart-pacbal-grouped',
              'pdf-chart-school-courses-summary',
            ];

      await exportPacbalReportToPdf({
        schoolName: schoolConfig.schoolName,
        academicYear,
        courseLabel:
          selectedCourse === 'ALL'
            ? `Tots els cursos (${enabledCourses.join(', ')})`
            : COURSE_LABELS[courseForSummary],
        lineLabel:
          allowedLines.length === 1
            ? '1 Grup (Grup A)'
            : selectedLine === 'ALL'
            ? `Grups ${allowedLines.join(' + ')}`
            : `Grup ${selectedLine}`,
        trimesterLabel: TRIMESTER_LABELS[selectedTrimester],
        summary,
        chartIds,
        activeSheet,
        activeCourse: activeEntryCourse,
        activeTrimester: selectedTrimester,
        barems,
        includeRoster: pdfIncludeRoster,
      });
      setShowPdfModal(false);
      showNotice('PDF generat i descarregat.');
    } catch (err) {
      console.error(err);
      showNotice('Error en generar el PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
      showNotice('No s’ha pogut iniciar sessió amb Google.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveCentreId(null);
    setActiveCloudCenter(null);
    setManagedCenters([]);
    setIsNewCenterFlow(false);
    clearUrlMode();
    setSheets(createSampleDataset(DEFAULT_SCHOOL_CONFIG.schoolName));
    setSchoolConfig(DEFAULT_SCHOOL_CONFIG);
    setShowSetupWizard(true);
    showNotice('Sessió tancada. Mode demostració local actiu.');
  };

  const openInviteModal = (prefill?: InviteCenterPrefill) => {
    setInvitePrefill(prefill || null);
    setShowShareModal(true);
  };

  const showCoordinatorTab = useMemo(() => {
    if (user) {
      if (user.email?.toLowerCase() === COORDINATOR_EMAIL) return true;
      if (managedCenters.length > 0) return true;
      if (activeCloudCenter && activeCloudCenter.coordinatorId === user.uid) return true;
      return !initialBoot.mode.centreId;
    }
    return !initialBoot.mode.centreId;
  }, [user, managedCenters.length, activeCloudCenter, initialBoot.mode.centreId]);

  const navItems: Array<{ id: TabId; label: string; mobileLabel: string }> = [
    { id: 'settings', label: 'Barems i grups', mobileLabel: 'Barems' },
    { id: 'entry', label: 'Entrada de dades', mobileLabel: 'Dades' },
    { id: 'charts', label: 'Gràfics PACBAL', mobileLabel: 'Gràfics' },
    { id: 'interannual', label: 'Comparativa interanual', mobileLabel: 'Interanual' },
    ...(showCoordinatorTab ? [{ id: 'centers' as const, label: 'Centres', mobileLabel: 'Centres' }] : []),
  ];

  const effectiveCourseForLineUI: CourseLevel =
    selectedCourse === 'ALL' || getCourseLineCount(selectedCourse) === 0
      ? enabledCourses[0] || 'I5'
      : selectedCourse;
  const visibleLinesForCourse = getLinesForCount(getCourseLineCount(effectiveCourseForLineUI));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: 3 zones (Brand | single-line nav links | 1 primary CTA) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#inici"
            onClick={(e) => {
              e.preventDefault();
              setShowSetupWizard(false);
              setActiveTab('charts');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            PACBAL Escolar
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((nav) => {
              const active = !showSetupWizard && activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setShowSetupWizard(false);
                    setActiveTab(nav.id);
                  }}
                  className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-sky-700 text-slate-900 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={showSetupWizard || activeTab === 'centers'}
              onClick={() => setShowPdfModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Exportar PDF
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => {
                setShowSetupWizard(false);
                setActiveTab(nav.id);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                !showSetupWizard && activeTab === nav.id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
              }`}
            >
              {nav.mobileLabel}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Control Bar */}
      {!showSetupWizard && activeTab !== 'centers' && (
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Academic Year */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500">Curs:</span>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddAcademicYear}
                  title="Afegir nou curs acadèmic"
                  className="p-1.5 text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="text-slate-200 hidden sm:inline">|</span>

              {/* Course Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {activeTab === 'charts' && enabledCourses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedCourse('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCourse === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tots els cursos
                  </button>
                )}
                {enabledCourses.map((course) => {
                  const count = getCourseLineCount(course);
                  const active = selectedCourse === course;
                  return (
                    <button
                      key={course}
                      type="button"
                      onClick={() => setSelectedCourse(course)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {course} ({count} {count === 1 ? 'grup' : 'grups'})
                    </button>
                  );
                })}
              </div>

              {/* Group / Line Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {activeTab !== 'entry' && visibleLinesForCourse.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedLine('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedLine === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {visibleLinesForCourse.join(' + ')}
                  </button>
                )}
                {visibleLinesForCourse.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setSelectedLine(line)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedLine === line ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Grup {line}
                  </button>
                ))}
              </div>

              {/* Trimester Filter (ONLY 1r and 3r trimestre) */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {TRIMESTER_IDS.map((tri) => (
                  <button
                    key={tri}
                    type="button"
                    onClick={() => setSelectedTrimester(tri)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedTrimester === tri
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {TRIMESTER_SHORT[tri]}
                  </button>
                ))}
              </div>
            </div>

            {/* Right side: Reconfigure, Share & Auth */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500">
                <span>{schoolConfig.schoolName || 'Nou centre'}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowSetupWizard(true)}
                  className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Configurar cursos i grups
                </button>
                {showCoordinatorTab && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => openInviteModal()}
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" />
                      Compartir enllaç inicial
                    </button>
                  </>
                )}
              </div>

              {user ? (
                <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                  <span className="text-slate-600 truncate max-w-[140px]" title={user.email || ''}>
                    {user.displayName || user.email}
                  </span>
                  {sheets.length === 0 && !activeCloudCenter && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleSeedCloudDemo}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Carregar mostra
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Tancar sessió"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sortir
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Connectar Google per desar
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        {statusNotice && (
          <div className="mb-4 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg flex items-center justify-between">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              Tancar
            </button>
          </div>
        )}

        {/* Active Invited Center Banner when coordinator enters a school */}
        {activeCloudCenter && user && activeCloudCenter.coordinatorId === user.uid && activeTab !== 'centers' && (
          <div className="mb-5 px-4 py-3 bg-sky-50 border border-sky-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-sky-950">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                Estàs dins l’aplicació del centre <strong>{activeCloudCenter.schoolName}</strong> (
                <span className="font-mono">{activeCloudCenter.schoolEmail}</span>). Els canvis que facis es desen
                directament al seu espai.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSetupWizard(false);
                  setActiveTab('centers');
                }}
                className="px-3 py-1.5 font-semibold text-sky-800 bg-white border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
              >
                Tornar a Centres
              </button>
              <button
                type="button"
                onClick={handleExitCenterContext}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Sortir del centre
              </button>
            </div>
          </div>
        )}

        {!user && !showSetupWizard && activeTab !== 'centers' && (
          <div className="mb-5 px-4 py-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                {initialBoot.mode.centreId ? (
                  <>
                    Has obert l’enllaç d’un centre convidat. <strong>Connecta el compte de Google del centre</strong>{' '}
                    per carregar i desar les dades al núvol de forma sincronitzada amb la coordinació.
                  </>
                ) : activeCentreId ? (
                  <>
                    Aquesta és una <strong>còpia independent del centre</strong> desada en aquest navegador.
                    Connecta el compte de Google del centre per desar les dades al núvol i accedir-hi des de qualsevol
                    dispositiu.
                  </>
                ) : (
                  <>
                    Estàs treballant en <strong>mode prova local</strong>. Connecta el teu compte de Google per desar
                    els resultats reals del centre al núvol.
                  </>
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignIn}
              className="text-sky-700 font-semibold hover:underline cursor-pointer whitespace-nowrap"
            >
              Iniciar sessió ara
            </button>
          </div>
        )}

        {isLoadingCloud ? (
          <div className="space-y-4">
            <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
            <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
          </div>
        ) : activeTab === 'centers' && !showSetupWizard ? (
          <CentersDirectory
            centers={managedCenters}
            activeCentreId={activeCloudCenter?.centreId || null}
            isSignedIn={Boolean(user)}
            isLoading={isLoadingCenters}
            onSignIn={handleSignIn}
            onOpenInviteModal={openInviteModal}
            onEnterCenter={enterCenterRecord}
            onDeleteCenter={handleDeleteCenter}
          />
        ) : showSetupWizard ? (
          <CourseSetupWizard
            initialConfig={schoolConfig}
            initialYear={academicYear}
            availableYears={availableYears}
            isSignedIn={Boolean(user)}
            isSaving={isSaving}
            isNewCenterFlow={isNewCenterFlow}
            onGenerate={handleGenerateWorkspace}
            onSaveToCloud={handleSaveSettingsToCloud}
            onOpenShare={showCoordinatorTab ? () => openInviteModal() : undefined}
          />
        ) : user && sheets.length === 0 && activeTab !== 'entry' && activeTab !== 'settings' ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto my-8">
            <h2 className="text-lg font-bold text-slate-900">Encara no tens dades PACBAL desades</h2>
            <p className="text-sm text-slate-600 mt-2 mb-6">
              Pots començar introduint els resultats del primer grup al full de càlcul o carregar un conjunt d’exemple
              multianual per provar tots els gràfics immediatament.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('entry')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Introduir primers resultats
              </button>
              {!activeCloudCenter && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSeedCloudDemo}
                  className="px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                >
                  Carregar escola d’exemple (2023–2026)
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'entry' && (
              <SpreadsheetEntry
                sheet={activeSheet}
                barems={barems}
                isSaving={isSaving}
                isSignedIn={Boolean(user)}
                onUpdateSheet={handleUpdateSheet}
                onSaveToCloud={handleSaveSheetToCloud}
              />
            )}

            {activeTab === 'charts' && (
              <ChartsDashboard
                sheets={sheets}
                academicYear={academicYear}
                selectedCourse={selectedCourse}
                selectedLine={selectedLine}
                selectedTrimester={selectedTrimester}
                schoolConfig={schoolConfig}
                barems={barems}
              />
            )}

            {activeTab === 'interannual' && (
              <InterannualComparison
                sheets={sheets}
                availableYears={availableYears}
                selectedCourse={selectedCourse}
                selectedLine={selectedLine}
                selectedTrimester={selectedTrimester}
                schoolConfig={schoolConfig}
                barems={barems}
              />
            )}

            {activeTab === 'settings' && (
              <BaremsSettings
                schoolConfig={schoolConfig}
                academicYear={academicYear}
                availableYears={availableYears}
                barems={barems}
                isSignedIn={Boolean(user)}
                isSaving={isSaving}
                onGenerateWorkspace={handleGenerateWorkspace}
                onSaveSettingsToCloud={handleSaveSettingsToCloud}
                onOpenShare={showCoordinatorTab ? () => openInviteModal() : undefined}
              />
            )}
          </>
        )}
      </main>

      {/* PDF Export Modal */}
      {showPdfModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Exportar informe PACBAL a PDF</h3>
            <p className="text-xs text-slate-600 mt-1">
              Es generarà un document A4 amb el resum estadístic, tots els gràfics visibles de la pestanya actual i, si ho
              marques, l’acta individual d’alumnat.
            </p>

            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
              <div>
                <strong>Centre:</strong> {schoolConfig.schoolName}
              </div>
              <div>
                <strong>Selecció:</strong> Curs {academicYear} ·{' '}
                {selectedCourse === 'ALL' ? `Tots (${enabledCourses.join(', ')})` : selectedCourse} ·{' '}
                {TRIMESTER_SHORT[selectedTrimester]}
              </div>
              <div>
                <strong>Vista inclosa:</strong>{' '}
                {activeTab === 'charts'
                  ? 'Gràfics PACBAL del curs i trimestre'
                  : activeTab === 'interannual'
                  ? 'Gràfics comparatius interanuals'
                  : 'Estadístiques del full actiu'}
              </div>
            </div>

            <label className="mt-4 flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pdfIncludeRoster}
                onChange={(e) => setPdfIncludeRoster(e.target.checked)}
                className="rounded border-slate-300 text-sky-700 focus:ring-sky-600"
              />
              Incloure taula individual de resultats i recomanacions del grup actiu
            </label>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel·lar
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportPdf}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isExportingPdf ? 'Generant PDF...' : 'Descarregar PDF'}
              </button>
            </div>
          </div>
          {(activeTab === 'entry' || activeTab === 'settings') && (
            <div className="fixed -left-[9999px] top-0 w-[900px] pointer-events-none opacity-0" aria-hidden="true">
              <ChartsDashboard
                idPrefix="pdf-"
                sheets={sheets}
                academicYear={academicYear}
                selectedCourse={selectedCourse}
                selectedLine={selectedLine}
                selectedTrimester={selectedTrimester}
                schoolConfig={schoolConfig}
                barems={barems}
              />
            </div>
          )}
        </div>
      )}

      {/* Share & Direct Gmail Invite Modal */}
      <ShareCenterModal
        isOpen={showShareModal}
        prefill={invitePrefill}
        isSending={isSendingInvite}
        onSendInvite={handleSendCenterInvite}
        onClose={() => {
          setShowShareModal(false);
          setInvitePrefill(null);
        }}
      />
    </div>
  );
}

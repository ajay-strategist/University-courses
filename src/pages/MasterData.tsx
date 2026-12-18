import { useState, useEffect } from 'react';
import { store } from '@/lib/store';
import type { College, Course, Program, AssessmentType, CourseDefaultSyllabus } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { 
  Building2, BookOpen, GraduationCap, Award, Plus, Trash2, Edit2, Upload, FileText, Download, List, Layers 
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CollegeLogo } from '@/components/common/CollegeLogo';

export default function MasterData() {
  const [activeTab, setActiveTab] = useState<'colleges' | 'courses' | 'programs'>('colleges');
  const [colleges, setColleges] = useState<College[]>([...store.colleges]);
  const [courses, setCourses] = useState<Course[]>([...store.courses]);
  const [programs, setPrograms] = useState<Program[]>([...store.programs]);
  const [defaultSyllabus, setDefaultSyllabus] = useState<CourseDefaultSyllabus[]>([...store.defaultSyllabus]);

  useEffect(() => {
    setColleges([...store.colleges]);
  }, [store.colleges.length, store.isInitialized]);

  // Selected course for syllabus editing
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');
  const [syllabusViewMode, setSyllabusViewMode] = useState<'list' | 'module'>('list');
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [bulkModuleName, setBulkModuleName] = useState<string>('Module 1');

  // Form Modals State
  const [showCollegeModal, setShowCollegeModal] = useState(false);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [showSyllabusTopicModal, setShowSyllabusTopicModal] = useState(false);

  // Form Inputs
  const [collegeForm, setCollegeForm] = useState<Partial<College>>({ 
    code: '', 
    name: '', 
    location: '', 
    contact_email: '',
    hod_email: '',
    logo_url: '', 
    image_url: '' 
  });
  const [courseForm, setCourseForm] = useState<Partial<Course>>({ code: '', name: '' });
  const [programForm, setProgramForm] = useState<Partial<Program>>({ code: '', name: '' });
  const [topicForm, setTopicForm] = useState<{ topic_no: number; topic_name: string; module_name: string }>({ topic_no: 1, topic_name: '', module_name: '' });

  const [editingCollegeId, setEditingCollegeId] = useState<string | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);

  // Add / Edit College
  const handleSaveCollege = async () => {
    if (!collegeForm.code || !collegeForm.name) {
      toast.error('Code and Name are required');
      return;
    }

    const saved = await store.saveCollege({
      id: editingCollegeId || undefined,
      code: collegeForm.code.toUpperCase(),
      name: collegeForm.name,
      location: collegeForm.location || '',
      contact_email: collegeForm.contact_email || '',
      hod_email: collegeForm.hod_email || '',
      logo_url: collegeForm.logo_url || '',
      image_url: collegeForm.image_url || '',
    });

    setColleges([...store.colleges]);
    setShowCollegeModal(false);
    setEditingCollegeId(null);
    setCollegeForm({ code: '', name: '', location: '', contact_email: '', hod_email: '', logo_url: '', image_url: '' });
    toast.success(`College ${saved.code} saved successfully!`);
  };

  // Add / Edit Course
  const handleSaveCourse = async () => {
    if (!courseForm.code || !courseForm.name) {
      toast.error('Course Code and Name are required');
      return;
    }
    const saved = await store.saveCourse({
      id: editingCourseId || undefined,
      code: courseForm.code.toUpperCase(),
      name: courseForm.name,
    });
    setCourses([...store.courses]);
    if (!selectedCourseId || editingCourseId === selectedCourseId) {
      setSelectedCourseId(saved.id);
    }
    setShowCourseModal(false);
    setEditingCourseId(null);
    setCourseForm({ code: '', name: '' });
    toast.success(`Course ${saved.name} saved successfully!`);
  };

  // Add / Edit Program
  const handleSaveProgram = async () => {
    if (!programForm.code || !programForm.name) {
      toast.error('Program Code and Name are required');
      return;
    }
    const saved = await store.saveProgram({
      id: editingProgramId || undefined,
      code: programForm.code.toUpperCase(),
      name: programForm.name,
    });
    setPrograms([...store.programs]);
    setShowProgramModal(false);
    setEditingProgramId(null);
    setProgramForm({ code: '', name: '' });
    toast.success(`Program ${saved.code} saved successfully!`);
  };

  // Add / Edit Default Syllabus Topic
  const handleSaveTopic = async () => {
    if (!topicForm.topic_name || !selectedCourseId) {
      toast.error('Topic name is required');
      return;
    }
    await store.saveDefaultSyllabusTopic({
      id: editingTopicId || undefined,
      course_id: selectedCourseId,
      topic_no: topicForm.topic_no,
      topic_name: topicForm.topic_name,
      module_name: topicForm.module_name.trim() || undefined,
      planned_hours: 0,
    });
    setDefaultSyllabus([...store.defaultSyllabus]);
    setShowSyllabusTopicModal(false);
    setEditingTopicId(null);
    setTopicForm({
      topic_no: store.defaultSyllabus.filter(s => s.course_id === selectedCourseId).length + 1,
      topic_name: '',
      module_name: topicForm.module_name.trim(),
    });
    toast.success(editingTopicId ? 'Topic updated' : 'Topic saved to default syllabus');
  };

  const handleBulkAssignModule = async () => {
    const mod = bulkModuleName.trim();
    if (!mod) {
      toast.error('Enter a module name (e.g., Module 1)');
      return;
    }
    if (selectedTopicIds.length === 0) {
      toast.error('Select at least one topic to assign');
      return;
    }
    for (const id of selectedTopicIds) {
      const existing = defaultSyllabus.find(s => s.id === id);
      if (existing) {
        await store.saveDefaultSyllabusTopic({ ...existing, module_name: mod });
      }
    }
    setDefaultSyllabus([...store.defaultSyllabus]);
    toast.success(`Assigned ${selectedTopicIds.length} topic(s) to ${mod}`);
    setSelectedTopicIds([]);
  };

  const handleImportTopics = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCourseId) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const parsed = XLSX.utils.sheet_to_json<any>(sheet);
        
        let count = 0;
        for (const [idx, row] of parsed.entries()) {
          const topic_name = row.topic_name || row['Topic Name'] || row.topic || row.Topic;
          if (topic_name) {
            const topic_no = Number(row.topic_no || row['Topic No'] || (idx + 1));
            const planned_hours = Number(row.planned_hours || row['Planned Hours'] || 0);
            const module_name = String(row.module_name || row['Module'] || row['Module Name'] || row.module || '').trim() || undefined;
            await store.saveDefaultSyllabusTopic({
              course_id: selectedCourseId,
              topic_no,
              topic_name,
              module_name,
              planned_hours
            });
            count++;
          }
        }
        setDefaultSyllabus([...store.defaultSyllabus]);
        toast.success(`Imported ${count} syllabus topics!`);
      } catch (err) {
        toast.error('Failed to parse file. Please upload a valid CSV/Excel file.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleExportDefaultSyllabus = () => {
    const selectedCourse = courses.find(c => c.id === selectedCourseId);
    const topics = defaultSyllabus.filter(s => s.course_id === selectedCourseId);
    if (topics.length === 0) {
      toast.error('No default syllabus topics to export');
      return;
    }
    const data = topics.map(t => ({
      'Topic No': t.topic_no,
      'Module': t.module_name || '',
      'Topic Name': t.topic_name,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Default Syllabus');
    XLSX.writeFile(wb, `${selectedCourse?.code || 'Course'}_Default_Syllabus.xlsx`);
    toast.success('Exported Default Syllabus (.xlsx)');
  };

  const selectedCourse = courses.find(c => c.id === selectedCourseId);
  const currentCourseSyllabus = defaultSyllabus.filter(s => s.course_id === selectedCourseId).sort((a, b) => a.topic_no - b.topic_no);
  const existingModules = Array.from(
    new Set(
      currentCourseSyllabus
        .map(t => t.module_name?.trim())
        .filter((m): m is string => !!m)
    )
  ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const groupedByModule = (() => {
    const groups: { moduleName: string; topics: CourseDefaultSyllabus[] }[] = [];
    const map = new Map<string, CourseDefaultSyllabus[]>();
    for (const t of currentCourseSyllabus) {
      const key = t.module_name?.trim() || 'Uncategorized';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    const keys = Array.from(map.keys()).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    for (const k of keys) {
      groups.push({ moduleName: k, topics: map.get(k)! });
    }
    return groups;
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Master Data Directory</h1>
          <p className="text-sm text-muted-foreground">Manage partner colleges, degree programs, tool courses, and default syllabi.</p>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-border bg-card rounded-xl p-1 gap-1">
        <button
          onClick={() => setActiveTab('colleges')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'colleges' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Building2 className="h-4 w-4" /> Colleges ({colleges.length})
        </button>
        <button
          onClick={() => setActiveTab('courses')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'courses' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <BookOpen className="h-4 w-4" /> Courses & Default Syllabus ({courses.length})
        </button>
        <button
          onClick={() => setActiveTab('programs')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
            activeTab === 'programs' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <GraduationCap className="h-4 w-4" /> Programs ({programs.length})
        </button>
      </div>

      {/* Tab 1: Colleges */}
      {activeTab === 'colleges' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold font-heading">Partner Colleges</h2>
            <Button onClick={() => setShowCollegeModal(true)} className="bg-primary text-primary-foreground hover:bg-primary-hover">
              <Plus className="h-4 w-4 mr-2" /> Add College
            </Button>
          </div>

          <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground font-mono text-xs uppercase">
                <tr>
                  <th className="p-4">Logo</th>
                  <th className="p-4">Code</th>
                  <th className="p-4">College Name</th>
                  <th className="p-4">Location</th>
                  <th className="p-4">Campus Image</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {colleges.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground text-xs font-mono">
                      No partner colleges added yet. Click "+ Add College" to register your first college.
                    </td>
                  </tr>
                ) : (
                  colleges.map((col) => (
                    <tr key={col.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-4">
                        <CollegeLogo
                          logoUrl={col.logo_url}
                          collegeCode={col.code}
                          collegeName={col.name}
                          className="h-9 w-9 rounded-lg object-contain p-0.5 border border-border bg-background shadow-xs shrink-0"
                          fallbackClassName="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center font-bold font-mono text-xs text-primary shrink-0"
                        />
                      </td>
                      <td className="p-4 font-mono font-bold text-accent">{col.code}</td>
                      <td className="p-4">
                        <div className="font-medium text-foreground">{col.name}</div>
                        {col.hod_email && (
                          <div className="text-xs font-mono text-primary flex items-center gap-1 mt-0.5">
                            <span className="text-muted-foreground">HOD:</span> {col.hod_email}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-muted-foreground">{col.location || '—'}</td>
                      <td className="p-4">
                        {col.image_url ? (
                          <img src={col.image_url} alt={`${col.name} Campus`} className="h-10 w-20 rounded-lg object-cover border border-border shadow-xs" />
                        ) : (
                          <span className="text-xs text-muted-foreground font-mono">No image</span>
                        )}
                      </td>
                      <td className="p-4 text-right space-x-1">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-primary hover:bg-primary/10" 
                          onClick={() => {
                            setEditingCollegeId(col.id);
                            setCollegeForm({
                              code: col.code,
                              name: col.name,
                              location: col.location || '',
                              contact_email: col.contact_email || '',
                              hod_email: col.hod_email || '',
                              logo_url: col.logo_url || '',
                              image_url: col.image_url || '',
                            });
                            setShowCollegeModal(true);
                          }}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-destructive hover:bg-destructive/10" 
                          onClick={async () => {
                            await store.deleteCollege(col.id);
                            setColleges([...store.colleges]);
                            toast.success('College removed');
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Courses & Default Syllabus */}
      {activeTab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Courses list */}
          <div className="space-y-4 lg:col-span-1">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-semibold font-heading">Tool Courses</h2>
              <Button size="sm" onClick={() => { setEditingCourseId(null); setCourseForm({ code: '', name: '' }); setShowCourseModal(true); }} className="bg-primary text-primary-foreground">
                <Plus className="h-4 w-4 mr-1" /> Add Course
              </Button>
            </div>
            <div className="bg-card rounded-2xl border border-border p-2 space-y-1">
              {courses.map((crs) => {
                const topicCount = defaultSyllabus.filter(s => s.course_id === crs.id).length;
                return (
                  <div
                    key={crs.id}
                    onClick={() => setSelectedCourseId(crs.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl transition-all text-left cursor-pointer ${
                      selectedCourseId === crs.id 
                        ? 'bg-primary-tint/80 border border-primary/30 text-primary font-semibold' 
                        : 'hover:bg-muted/50 text-foreground'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-bold shrink-0">{crs.code}</span>
                      <span className="truncate text-sm font-medium">{crs.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <span className="text-xs text-muted-foreground font-mono mr-1">{topicCount} topics</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Edit course"
                        className="h-7 w-7 text-primary hover:bg-primary/20"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingCourseId(crs.id);
                          setCourseForm({ code: crs.code, name: crs.name });
                          setShowCourseModal(true);
                        }}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Delete course"
                        className="h-7 w-7 text-destructive hover:bg-destructive/20"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (confirm(`Remove course "${crs.name}"? This will delete its default syllabus topics.`)) {
                            await store.deleteCourse(crs.id);
                            setCourses([...store.courses]);
                            if (selectedCourseId === crs.id) {
                              setSelectedCourseId(store.courses[0]?.id || '');
                            }
                            toast.success('Course removed');
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Default Syllabus Editor */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-card p-4 rounded-2xl border border-border">
              <div>
                <h3 className="font-heading font-bold text-foreground">
                  Default Syllabus: <span className="text-primary font-mono">{selectedCourse?.name} ({selectedCourse?.code})</span>
                </h3>
                <p className="text-xs text-muted-foreground">Template syllabus copied automatically when adding this course to a batch.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* 2 Display Modes: Topic List (Current) vs Module View */}
                <div className="flex items-center gap-1 bg-sunken p-1 rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setSyllabusViewMode('list')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                      syllabusViewMode === 'list'
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" /> Topic List
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyllabusViewMode('module')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                      syllabusViewMode === 'module'
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" /> Module View
                  </button>
                </div>

                <Button size="sm" variant="outline" onClick={handleExportDefaultSyllabus} className="h-8 text-xs">
                  <Download className="h-3.5 w-3.5 mr-1" /> Export Syllabus (.xlsx)
                </Button>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80">
                  <Upload className="h-3.5 w-3.5" /> CSV Import
                  <input type="file" accept=".csv, .xlsx" onChange={handleImportTopics} className="hidden" />
                </label>
                <Button size="sm" onClick={() => {
                  setEditingTopicId(null);
                  setTopicForm({ topic_no: currentCourseSyllabus.length + 1, topic_name: '', module_name: existingModules[0] || 'Module 1' });
                  setShowSyllabusTopicModal(true);
                }} className="bg-primary text-primary-foreground">
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Topic
                </Button>
              </div>
            </div>

            {syllabusViewMode === 'list' && selectedTopicIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-primary/5 border border-primary/25 rounded-2xl px-4 py-2.5">
                <span className="text-xs font-mono font-semibold text-primary">
                  {selectedTopicIds.length} topic(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={bulkModuleName}
                    onChange={(e) => setBulkModuleName(e.target.value)}
                    placeholder="e.g. Module 1"
                    className="h-8 w-40 text-xs bg-background"
                  />
                  {['Module 1', 'Module 2', 'Module 3'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBulkModuleName(preset)}
                      className="text-[11px] font-mono px-2 py-1 rounded-lg bg-background border border-border hover:border-primary/40 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                  <Button size="sm" onClick={handleBulkAssignModule} className="h-8 text-xs bg-primary text-primary-foreground">
                    Assign Module
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedTopicIds([])} className="h-8 text-xs">
                    Clear
                  </Button>
                </div>
              </div>
            )}

            {syllabusViewMode === 'module' ? (
              <div className="space-y-3">
                {currentCourseSyllabus.length === 0 ? (
                  <div className="bg-card rounded-2xl border border-border p-6 text-center text-muted-foreground text-xs font-mono">
                    No default syllabus topics configured for this course yet.
                  </div>
                ) : (
                  groupedByModule.map((grp) => (
                    <div key={grp.moduleName} className="bg-card rounded-2xl border border-border p-4 shadow-sm space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-heading font-bold text-sm px-2.5 py-0.5 rounded-lg ${
                          grp.moduleName === 'Uncategorized'
                            ? 'bg-muted text-muted-foreground'
                            : 'bg-primary/10 text-primary'
                        }`}>
                          {grp.moduleName}
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {grp.topics.length} {grp.topics.length === 1 ? 'topic' : 'topics'}
                        </span>
                      </div>
                      <p className="text-sm text-foreground leading-relaxed">
                        <strong className="text-primary">{grp.moduleName}:</strong>{' '}
                        {grp.topics.map((t) => t.topic_name).join(', ')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground font-mono text-xs uppercase">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={currentCourseSyllabus.length > 0 && selectedTopicIds.length === currentCourseSyllabus.length}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedTopicIds(currentCourseSyllabus.map(t => t.id));
                            else setSelectedTopicIds([]);
                          }}
                          className="rounded border-border cursor-pointer"
                        />
                      </th>
                      <th className="p-3 w-14 text-center">#</th>
                      <th className="p-3 w-36">Module</th>
                      <th className="p-3">Topic Description</th>
                      <th className="p-3 w-24 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {currentCourseSyllabus.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground text-xs font-mono">
                          No default syllabus topics configured for this course yet.
                        </td>
                      </tr>
                    ) : (
                      currentCourseSyllabus.map((topic) => {
                        const isChecked = selectedTopicIds.includes(topic.id);
                        return (
                          <tr key={topic.id} className="hover:bg-muted/30">
                            <td className="p-3 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedTopicIds(prev => [...prev, topic.id]);
                                  else setSelectedTopicIds(prev => prev.filter(id => id !== topic.id));
                                }}
                                className="rounded border-border cursor-pointer"
                              />
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-muted-foreground">{topic.topic_no}</td>
                            <td className="p-3">
                              {topic.module_name ? (
                                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary whitespace-nowrap">
                                  {topic.module_name}
                                </span>
                              ) : (
                                <span className="text-[11px] font-mono text-muted-foreground/60">—</span>
                              )}
                            </td>
                            <td className="p-3 font-medium text-foreground">{topic.topic_name}</td>
                            <td className="p-3 text-right space-x-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-primary"
                                title="Edit topic / module"
                                onClick={() => {
                                  setEditingTopicId(topic.id);
                                  setTopicForm({
                                    topic_no: topic.topic_no,
                                    topic_name: topic.topic_name,
                                    module_name: topic.module_name || '',
                                  });
                                  setShowSyllabusTopicModal(true);
                                }}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={async () => {
                                await store.deleteDefaultSyllabusTopic(topic.id);
                                setDefaultSyllabus([...store.defaultSyllabus]);
                              }}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Programs */}
      {activeTab === 'programs' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold font-heading">Academic Programs</h2>
            <Button onClick={() => { setEditingProgramId(null); setProgramForm({ code: '', name: '' }); setShowProgramModal(true); }} className="bg-primary text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" /> Add Program
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {programs.length === 0 ? (
              <div className="col-span-full card-meridian p-8 text-center text-xs font-mono text-muted-foreground">
                No academic programs added yet. Click "+ Add Program" to create degree programs.
              </div>
            ) : (
              programs.map((prog) => (
                <div key={prog.id} className="card-meridian p-5 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-accent/15 text-accent font-bold">{prog.code}</span>
                    <h3 className="font-bold text-foreground mt-2">{prog.name}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 text-primary hover:bg-primary/10" 
                      onClick={() => {
                        setEditingProgramId(prog.id);
                        setProgramForm({ code: prog.code, name: prog.name });
                        setShowProgramModal(true);
                      }}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 text-destructive hover:bg-destructive/10" 
                      onClick={async () => {
                        if (confirm(`Remove academic program "${prog.name}"?`)) {
                          await store.deleteProgram(prog.id);
                          setPrograms([...store.programs]);
                          toast.success('Program removed');
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: Add College */}
      {showCollegeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-bold font-heading">{editingCollegeId ? 'Edit Partner College' : 'Add Partner College'}</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">College Short Code (e.g. MIM)</label>
                <Input value={collegeForm.code} onChange={(e) => setCollegeForm({ ...collegeForm, code: e.target.value })} placeholder="MIM" className="mt-1 font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Full College Name</label>
                <Input value={collegeForm.name} onChange={(e) => setCollegeForm({ ...collegeForm, name: e.target.value })} placeholder="Marian College" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Location / Campus</label>
                <Input value={collegeForm.location} onChange={(e) => setCollegeForm({ ...collegeForm, location: e.target.value })} placeholder="Kuttikkanam" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Contact Email</label>
                <Input type="email" value={collegeForm.contact_email || ''} onChange={(e) => setCollegeForm({ ...collegeForm, contact_email: e.target.value })} placeholder="office@college.ac.in" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">HOD / Higher Authority Emails (Weekly, Monthly &amp; Risk Reports — comma-separated)</label>
                <Input type="text" value={collegeForm.hod_email || ''} onChange={(e) => setCollegeForm({ ...collegeForm, hod_email: e.target.value })} placeholder="hod.mgmt@college.ac.in, principal@college.ac.in" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">College Logo URL</label>
                <Input value={collegeForm.logo_url} onChange={(e) => setCollegeForm({ ...collegeForm, logo_url: e.target.value })} placeholder="https://example.com/logo.png" className="mt-1 font-mono" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">College Campus Image URL</label>
                <Input value={collegeForm.image_url} onChange={(e) => setCollegeForm({ ...collegeForm, image_url: e.target.value })} placeholder="https://example.com/campus.jpg" className="mt-1 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowCollegeModal(false); setEditingCollegeId(null); }}>Cancel</Button>
              <Button onClick={handleSaveCollege} className="bg-primary text-primary-foreground">
                {editingCollegeId ? 'Save Changes' : 'Add College'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Add / Edit Course */}
      {showCourseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-bold font-heading">{editingCourseId ? 'Edit Tool Course' : 'Add Tool Course'}</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Course Code (e.g. XL, PBI, R)</label>
                <Input value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} placeholder="PBI" className="mt-1 font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Course Name</label>
                <Input value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} placeholder="Power BI" className="mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowCourseModal(false); setEditingCourseId(null); setCourseForm({ code: '', name: '' }); }}>Cancel</Button>
              <Button onClick={handleSaveCourse} className="bg-primary text-primary-foreground">
                {editingCourseId ? 'Save Changes' : 'Save Course'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Add / Edit Program */}
      {showProgramModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-bold font-heading">{editingProgramId ? 'Edit Academic Program' : 'Add Academic Program'}</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Program Code (e.g. BBA)</label>
                <Input value={programForm.code} onChange={(e) => setProgramForm({ ...programForm, code: e.target.value })} placeholder="BBA" className="mt-1 font-mono uppercase" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Program Name</label>
                <Input value={programForm.name} onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })} placeholder="Bachelor of Business Administration" className="mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowProgramModal(false); setEditingProgramId(null); setProgramForm({ code: '', name: '' }); }}>Cancel</Button>
              <Button onClick={handleSaveProgram} className="bg-primary text-primary-foreground">
                {editingProgramId ? 'Save Changes' : 'Save Program'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Add / Edit Default Syllabus Topic */}
      {showSyllabusTopicModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-bold font-heading">
              {editingTopicId ? 'Edit' : 'Add'} Topic — {selectedCourse?.name} Default Syllabus
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Topic Number</label>
                <Input type="number" value={topicForm.topic_no} onChange={(e) => setTopicForm({ ...topicForm, topic_no: Number(e.target.value) })} className="mt-1 font-mono" />
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Module (e.g. Module 1, Module 2)</label>
                <Input
                  value={topicForm.module_name}
                  onChange={(e) => setTopicForm({ ...topicForm, module_name: e.target.value })}
                  placeholder="Module 1"
                  className="mt-1"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {Array.from(new Set(['Module 1', 'Module 2', 'Module 3', ...existingModules])).map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => setTopicForm({ ...topicForm, module_name: mod })}
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-md border cursor-pointer ${
                        topicForm.module_name === mod
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-sunken text-muted-foreground border-border hover:text-foreground'
                      }`}
                    >
                      {mod}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-mono font-medium text-muted-foreground">Topic Name / Title</label>
                <Input value={topicForm.topic_name} onChange={(e) => setTopicForm({ ...topicForm, topic_name: e.target.value })} placeholder="Data Modeling & DAX" className="mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowSyllabusTopicModal(false); setEditingTopicId(null); }}>Cancel</Button>
              <Button onClick={handleSaveTopic} className="bg-primary text-primary-foreground">
                {editingTopicId ? 'Save Changes' : 'Save Topic'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

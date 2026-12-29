import { create } from 'zustand';
import {
  clearActiveAutosave,
  deleteStoredProject,
  listStoredProjects,
  saveActiveAutosave,
  saveStoredProject,
  type PerlaPixelProject,
} from '../domain/project';

function createProjectId(): string {
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface ProjectsState {
  currentProjectId: string;
  currentProjectName: string;
  currentCreatedAt: string;
  projects: PerlaPixelProject[];
  isLoaded: boolean;

  hydrate: () => Promise<void>;
  setCurrentMeta: (params: { id?: string; name?: string; createdAt?: string }) => void;
  saveSnapshot: (
    snapshot: Omit<PerlaPixelProject, 'id' | 'name' | 'createdAt' | 'updatedAt'>,
  ) => Promise<PerlaPixelProject>;
  startNewProject: (name?: string) => void;
  renameProject: (id: string, name: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<PerlaPixelProject | null>;
  deleteProject: (id: string) => Promise<void>;
  resetProjectsStore: () => void;
}

function makeInitial() {
  return {
    currentProjectId: createProjectId(),
    currentProjectName: 'Diseño sin título',
    currentCreatedAt: new Date().toISOString(),
    projects: [] as PerlaPixelProject[],
    isLoaded: false,
  };
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  ...makeInitial(),

  hydrate: async () => {
    const items = await listStoredProjects();
    set({ projects: items, isLoaded: true });
  },

  setCurrentMeta: ({ id, name, createdAt }) => {
    set((state) => ({
      currentProjectId: id ?? state.currentProjectId,
      currentProjectName:
        name !== undefined ? name.trim() || 'Diseño sin título' : state.currentProjectName,
      currentCreatedAt: createdAt ?? state.currentCreatedAt,
    }));
  },

  saveSnapshot: async (snapshot) => {
    const state = get();
    const now = new Date().toISOString();
    const project: PerlaPixelProject = {
      id: state.currentProjectId,
      name: state.currentProjectName,
      createdAt: state.currentCreatedAt,
      updatedAt: now,
      ...snapshot,
    };

    saveActiveAutosave(project);
    const others = state.projects.filter((p) => p.id !== project.id);
    set({ projects: [project, ...others] });
    await saveStoredProject(project);
    return project;
  },

  startNewProject: (name = 'Diseño sin título') => {
    const now = new Date().toISOString();
    set({
      currentProjectId: createProjectId(),
      currentProjectName: name,
      currentCreatedAt: now,
    });
  },

  renameProject: async (id, name) => {
    const clean = name.trim() || 'Diseño sin título';
    const state = get();
    const now = new Date().toISOString();
    let updatedProject: PerlaPixelProject | null = null;

    const nextProjects = state.projects.map((p) => {
      if (p.id !== id) return p;
      updatedProject = { ...p, name: clean, updatedAt: now };
      return updatedProject;
    });

    set({
      projects: nextProjects,
      ...(state.currentProjectId === id ? { currentProjectName: clean } : {}),
    });

    if (updatedProject) {
      await saveStoredProject(updatedProject);
      if (state.currentProjectId === id) {
        saveActiveAutosave(updatedProject);
      }
    }
  },

  duplicateProject: async (id) => {
    const original = get().projects.find((p) => p.id === id);
    if (!original) return null;
    const now = new Date().toISOString();
    const copy: PerlaPixelProject = {
      ...original,
      id: createProjectId(),
      name: `Copia de ${original.name}`,
      createdAt: now,
      updatedAt: now,
      beads: { ...original.beads },
    };

    set((state) => ({ projects: [copy, ...state.projects] }));
    await saveStoredProject(copy);
    return copy;
  },

  deleteProject: async (id) => {
    const state = get();
    const remaining = state.projects.filter((p) => p.id !== id);
    set({ projects: remaining });
    await deleteStoredProject(id);
    if (state.currentProjectId === id) {
      clearActiveAutosave();
      set({
        currentProjectId: createProjectId(),
        currentProjectName: 'Diseño sin título',
        currentCreatedAt: new Date().toISOString(),
      });
    }
  },

  resetProjectsStore: () => {
    clearActiveAutosave();
    set(makeInitial());
  },
}));

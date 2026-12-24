const QUICK_CREATE_STORAGE_KEY = "maintenx_quick_create_state_v1";

function readStore() {
  try {
    const raw = sessionStorage.getItem(QUICK_CREATE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStore(payload) {
  try {
    if (!payload) {
      sessionStorage.removeItem(QUICK_CREATE_STORAGE_KEY);
    } else {
      sessionStorage.setItem(QUICK_CREATE_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Starts a quick-create navigation flow while preserving the parent form's state.
 */
export function startQuickCreate(navigate, { returnTo, modalKey = "add", editingId = null, targetField, draft, targetRoute, targetPathMatch }) {
  const cleanReturnTo = returnTo || window.location.pathname;
  const payload = {
    active: true,
    returnTo: cleanReturnTo,
    modalKey,
    editingId: editingId || null,
    targetField,
    targetPathMatch: targetPathMatch || targetRoute,
    draft: draft || {},
    result: null,
    startedAt: Date.now(),
  };
  writeStore(payload);
  navigate(targetRoute, {
    state: {
      quickCreate: true,
      returnTo: cleanReturnTo,
      modalKey,
      targetField,
    },
  });
}

/**
 * Checks on target creation page whether the user arrived via quick-create from a parent form.
 */
export function getQuickCreateTargetContext(location, expectedPaths = []) {
  const store = readStore();
  const stateQuick = Boolean(location?.state?.quickCreate);
  if (!store || !store.active) return null;

  const currentPath = location?.pathname || window.location.pathname;
  const matchesPath =
    expectedPaths.length === 0 ||
    expectedPaths.some((p) => currentPath === p || store.targetPathMatch === p);

  if (!matchesPath && !stateQuick) return null;
  // Expire stale entries after 30 minutes
  if (store.startedAt && Date.now() - store.startedAt > 30 * 60 * 1000) {
    writeStore(null);
    return null;
  }
  return store;
}

/**
 * Completes target creation and navigates back to the parent form with the newly created record.
 */
export function completeQuickCreateAndReturn(navigate, createdRecord) {
  const store = readStore();
  if (!store || !store.active || !store.returnTo) return false;

  const nextStore = {
    ...store,
    active: false,
    completed: true,
    result: {
      id: createdRecord?.id || "",
      code: createdRecord?.code || "",
      name: createdRecord?.name || "",
      label: createdRecord?.name || createdRecord?.code || "",
    },
  };
  writeStore(nextStore);
  navigate(store.returnTo, {
    state: {
      quickCreateReturn: true,
      modalKey: store.modalKey,
      targetField: store.targetField,
      result: nextStore.result,
    },
  });
  return true;
}

/**
 * Cancels quick-create on target page and returns to parent form preserving previously entered fields.
 */
export function cancelQuickCreateAndReturn(navigate) {
  const store = readStore();
  if (!store || !store.returnTo) return false;

  writeStore({
    ...store,
    active: false,
    completed: false,
    result: null,
  });
  navigate(store.returnTo, {
    state: {
      quickCreateReturn: true,
      modalKey: store.modalKey,
    },
  });
  return true;
}

/**
 * Consumes preserved parent form state and any newly created record upon returning to the parent page.
 */
export function consumeQuickCreateResume(currentPathname) {
  const store = readStore();
  if (!store || store.active) return null;

  const normalizedCurrent = String(currentPathname || window.location.pathname || "").replace(/\/+$/, "");
  const normalizedReturn = String(store.returnTo || "").replace(/\/+$/, "");
  if (normalizedReturn && normalizedCurrent && normalizedCurrent !== normalizedReturn) {
    return null;
  }

  writeStore(null);
  return {
    modalKey: store.modalKey,
    editingId: store.editingId,
    targetField: store.targetField,
    draft: store.draft || {},
    result: store.completed ? store.result : null,
  };
}

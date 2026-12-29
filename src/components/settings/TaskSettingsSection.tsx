
import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import {
  formatDisplayNumber,
  getActiveSubtasksForDate,
  isTaskActiveOnDate
} from '../../lib/rules/calculations';
import { validateTaskInput } from '../../lib/rules/validation';
import type { TaskItem, TaskType } from '../../types/drt';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';

interface TaskSettingsSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface SubtaskDraft {
  id?: string;
  title: string;
}

export function TaskSettingsSection({ onNotify }: TaskSettingsSectionProps) {
  const {
    tasks,
    currentTrackingDate,
    addTask,
    editTask,
    deleteTasks
  } = useDrtStore();

  const activeTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.deletedDate === null &&
            isTaskActiveOnDate(t, currentTrackingDate)
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks, currentTrackingDate]
  );

  // Add Task state
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addType, setAddType] = useState<TaskType>('target_time');
  const [addTarget, setAddTarget] = useState('60');
  const [addSubtasks, setAddSubtasks] = useState<string[]>([]);
  const [addError, setAddError] = useState<string | null>(null);
  const [savingAdd, setSavingAdd] = useState(false);

  // Edit Task state
  const [editOpen, setEditOpen] = useState(false);
  const [selectedEditTaskId, setSelectedEditTaskId] = useState<string>('');
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<TaskType>('target_time');
  const [editTarget, setEditTarget] = useState('60');
  const [editSubtasks, setEditSubtasks] = useState<SubtaskDraft[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [typeChangeWarningOpen, setTypeChangeWarningOpen] = useState(false);
  const [pendingDeleteSubtask, setPendingDeleteSubtask] = useState<{
    index: number;
    title: string;
  } | null>(null);

  // Delete Task state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedDeleteIds, setSelectedDeleteIds] = useState<string[]>([]);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [savingDelete, setSavingDelete] = useState(false);

  function openAddModal() {
    setAddName('');
    setAddType('target_time');
    setAddTarget('60');
    setAddSubtasks([]);
    setAddError(null);
    setAddOpen(true);
  }

  async function handleSaveNewTask(e: React.FormEvent) {
    e.preventDefault();
    if (savingAdd) return;
    setAddError(null);
    const targetNum = addType === 'checkbox' ? 1 : Number(addTarget);
    const err = validateTaskInput(addName, addType, targetNum, addSubtasks);
    if (err) {
      setAddError(err);
      return;
    }

    setSavingAdd(true);
    try {
      await addTask({
        name: addName.trim(),
        taskType: addType,
        targetValue: targetNum,
        subtaskTitles: addSubtasks.map((s) => s.trim())
      });
      setAddOpen(false);
      onNotify('Task added successfully.', 'success');
    } catch (e2) {
      const msg = (e2 as Error).message || 'Could not add task.';
      setAddError(msg);
      onNotify(msg, 'error');
    } finally {
      setSavingAdd(false);
    }
  }

  function populateEditForm(task: TaskItem) {
    setSelectedEditTaskId(task.id);
    setEditName(task.name);
    setEditType(task.taskType);
    setEditTarget(String(task.targetValue));
    setEditSubtasks(
      getActiveSubtasksForDate(task, currentTrackingDate).map((s) => ({
        id: s.id,
        title: s.title
      }))
    );
    setEditError(null);
  }

  function openEditModal() {
    if (activeTasks.length > 0) {
      populateEditForm(activeTasks[0]);
    } else {
      setSelectedEditTaskId('');
    }
    setEditOpen(true);
  }

  const editingTask = activeTasks.find((t) => t.id === selectedEditTaskId) || null;
  const singleDeleteTask =
    selectedDeleteIds.length === 1
      ? activeTasks.find((t) => t.id === selectedDeleteIds[0]) || null
      : null;

  async function performSaveEdit(clearTodayOwnEntry: boolean) {
    if (!editingTask || savingEdit) return;
    setSavingEdit(true);
    try {
      const targetNum = editType === 'checkbox' ? 1 : Number(editTarget);
      await editTask(editingTask.id, {
        name: editName.trim(),
        taskType: editType,
        targetValue: targetNum,
        subtasks: editSubtasks.map((s) => ({ id: s.id, title: s.title.trim() })),
        clearTodayOwnEntry
      });
      setTypeChangeWarningOpen(false);
      setEditOpen(false);
      onNotify('Task updated. Past history snapshots were preserved.', 'success');
    } catch (err) {
      const msg = (err as Error).message || 'Failed to update task.';
      setEditError(msg);
      onNotify(msg, 'error');
      setTypeChangeWarningOpen(false);
    } finally {
      setSavingEdit(false);
    }
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTask || savingEdit) return;
    setEditError(null);

    const targetNum = editType === 'checkbox' ? 1 : Number(editTarget);
    const err = validateTaskInput(
      editName,
      editType,
      targetNum,
      editSubtasks.map((s) => s.title)
    );
    if (err) {
      setEditError(err);
      return;
    }

    if (editType !== editingTask.taskType) {
      setTypeChangeWarningOpen(true);
      return;
    }

    void performSaveEdit(false);
  }

  function openDeleteModal() {
    setSelectedDeleteIds([]);
    setDeleteError(null);
    setDeleteOpen(true);
  }

  function handleRequestDelete() {
    if (savingDelete) return;
    if (selectedDeleteIds.length === 0) {
      setDeleteError('Please select the task.');
      return;
    }
    setDeleteError(null);
    setConfirmDeleteOpen(true);
  }

  async function handleConfirmDelete() {
    if (savingDelete) return;
    setSavingDelete(true);
    try {
      await deleteTasks(selectedDeleteIds);
      setConfirmDeleteOpen(false);
      setDeleteOpen(false);
      onNotify('Selected tasks deleted. Saved history is preserved.', 'success');
    } catch (err) {
      const msg = (err as Error).message || 'Could not delete selected tasks.';
      setDeleteError(msg);
      onNotify(msg, 'error');
      setConfirmDeleteOpen(false);
    } finally {
      setSavingDelete(false);
    }
  }

  return (
    <section
      aria-labelledby="task-settings-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div>
        <h2 id="task-settings-heading" className="text-lg font-bold text-text">
          Task Settings
        </h2>
        <p className="text-xs text-muted">
          Add, edit, or delete your active tasks ({activeTasks.length} active today). Historical
          snapshots remain intact when tasks change.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Task
        </Button>
        <Button variant="outline" onClick={openEditModal} disabled={activeTasks.length === 0}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Edit Task
        </Button>
        <Button variant="outline" onClick={openDeleteModal} disabled={activeTasks.length === 0}>
          <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
          Delete Task
        </Button>
      </div>

      {/* Add Task Modal */}
      <Modal
        open={addOpen}
        onClose={() => {
          if (!savingAdd) setAddOpen(false);
        }}
        title="Add Task"
        closeOnBackdropClick={!savingAdd}
        dismissible={!savingAdd}
      >
        <form onSubmit={handleSaveNewTask} className="space-y-4">
          <div>
            <label htmlFor="add-task-name" className="block text-sm font-medium">
              Task Name
            </label>
            <input
              id="add-task-name"
              type="text"
              required
              disabled={savingAdd}
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              className="mt-1 w-full disabled:opacity-60"
              placeholder="e.g., Study, Exercise, Reading"
            />
          </div>

          <div>
            <label htmlFor="add-task-type" className="block text-sm font-medium">
              Task Type
            </label>
            <select
              id="add-task-type"
              disabled={savingAdd}
              value={addType}
              onChange={(e) => {
                const next = e.target.value as TaskType;
                setAddType(next);
                if (next === 'target_time') setAddTarget('60');
                else if (next === 'target_count') setAddTarget('4');
                else setAddTarget('1');
              }}
              className="mt-1 w-full disabled:opacity-60"
            >
              <option value="target_time">Target Time (minutes)</option>
              <option value="target_count">Target Count</option>
              <option value="checkbox">Check Box</option>
            </select>
          </div>

          {addType !== 'checkbox' && (
            <div>
              <label htmlFor="add-task-target" className="block text-sm font-medium">
                {addType === 'target_time' ? 'Target Time (minutes)' : 'Target Count'}
              </label>
              <input
                id="add-task-target"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="any"
                required
                disabled={savingAdd}
                value={addTarget}
                onChange={(e) => setAddTarget(e.target.value)}
                className="mt-1 w-full disabled:opacity-60"
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Subtasks (optional)</span>
              <Button
                variant="outline"
                size="sm"
                disabled={savingAdd}
                onClick={() => setAddSubtasks((prev) => [...prev, ''])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Subtask
              </Button>
            </div>
            {addSubtasks.map((title, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  disabled={savingAdd}
                  value={title}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAddSubtasks((prev) => prev.map((t, i) => (i === idx ? val : t)));
                  }}
                  placeholder={`Subtask ${idx + 1}`}
                  aria-label={`Subtask ${idx + 1}`}
                  className="flex-1 disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={savingAdd}
                  onClick={() => setAddSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove subtask ${idx + 1}`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border text-danger hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          {addError && (
            <p role="alert" className="text-sm text-danger">
              {addError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={savingAdd}
              onClick={() => {
                if (!savingAdd) setAddOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingAdd} loadingLabel="Creating...">
              Save Task
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Task Modal */}
      <Modal
        open={editOpen}
        onClose={() => {
          if (!savingEdit) setEditOpen(false);
        }}
        title="Edit Task"
        closeOnBackdropClick={!savingEdit}
        dismissible={!savingEdit}
        maxWidthClass="max-w-xl"
      >
        {activeTasks.length === 0 ? (
          <p className="text-sm text-muted">No active tasks available to edit.</p>
        ) : (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <label htmlFor="edit-select-task" className="block text-sm font-medium">
                Select Task
              </label>
              <select
                id="edit-select-task"
                disabled={savingEdit}
                value={selectedEditTaskId}
                onChange={(e) => {
                  const found = activeTasks.find((t) => t.id === e.target.value);
                  if (found) populateEditForm(found);
                }}
                className="mt-1 w-full disabled:opacity-60"
              >
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (
                    {t.taskType === 'checkbox'
                      ? 'Check Box'
                      : `${formatDisplayNumber(t.targetValue)} ${
                          t.taskType === 'target_time' ? 'min' : 'count'
                        }`}
                    )
                  </option>
                ))}
              </select>
            </div>

            {editingTask && (
              <>
                <div>
                  <label htmlFor="edit-task-name" className="block text-sm font-medium">
                    Task Name
                  </label>
                  <input
                    id="edit-task-name"
                    type="text"
                    required
                    disabled={savingEdit}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="edit-task-type" className="block text-sm font-medium">
                    Task Type
                  </label>
                  <select
                    id="edit-task-type"
                    disabled={savingEdit}
                    value={editType}
                    onChange={(e) => {
                      const next = e.target.value as TaskType;
                      setEditType(next);
                      if (next === 'checkbox') setEditTarget('1');
                      else if (editTarget === '1' && next === 'target_time') setEditTarget('60');
                    }}
                    className="mt-1 w-full disabled:opacity-60"
                  >
                    <option value="target_time">Target Time (minutes)</option>
                    <option value="target_count">Target Count</option>
                    <option value="checkbox">Check Box</option>
                  </select>
                </div>

                {editType !== 'checkbox' && (
                  <div>
                    <label htmlFor="edit-task-target" className="block text-sm font-medium">
                      {editType === 'target_time' ? 'Target Time (minutes)' : 'Target Count'}
                    </label>
                    <input
                      id="edit-task-target"
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      step="any"
                      required
                      disabled={savingEdit}
                      value={editTarget}
                      onChange={(e) => setEditTarget(e.target.value)}
                      className="mt-1 w-full disabled:opacity-60"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Subtasks</span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={savingEdit}
                      onClick={() => setEditSubtasks((prev) => [...prev, { title: '' }])}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Subtask
                    </Button>
                  </div>
                  {editSubtasks.map((sub, idx) => (
                    <div key={sub.id || `new-${idx}`} className="flex gap-2">
                      <input
                        type="text"
                        disabled={savingEdit}
                        value={sub.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditSubtasks((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, title: val } : s))
                          );
                        }}
                        placeholder={`Subtask ${idx + 1}`}
                        aria-label={`Edit subtask ${idx + 1}`}
                        className="flex-1 disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => {
                          if (sub.id) {
                            setPendingDeleteSubtask({
                              index: idx,
                              title: sub.title.trim() || `Subtask ${idx + 1}`
                            });
                          } else {
                            setEditSubtasks((prev) => prev.filter((_, i) => i !== idx));
                          }
                        }}
                        aria-label={`Remove subtask ${idx + 1}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border text-danger hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {editError && (
              <p role="alert" className="text-sm text-danger">
                {editError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                disabled={savingEdit}
                onClick={() => {
                  if (!savingEdit) setEditOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!editingTask}
                loading={savingEdit}
                loadingLabel="Saving..."
              >
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Warning when task type changes */}
      <ConfirmDialog
        open={typeChangeWarningOpen}
        title="Task Type Change Warning"
        message={
          "Changing this task's type will clear ONLY today's own entry for this task.\n\nSubtask states, other tasks, and all past historical records will remain intact. Continue?"
        }
        confirmLabel="Change Type & Save"
        cancelLabel="Cancel"
        loadingLabel="Saving..."
        loading={savingEdit}
        onConfirm={() => void performSaveEdit(true)}
        onCancel={() => {
          if (!savingEdit) setTypeChangeWarningOpen(false);
        }}
      />

      {/* Confirm removing an existing saved subtask from the Edit Task draft */}
      <ConfirmDialog
        open={pendingDeleteSubtask !== null}
        title="Delete Subtask?"
        message={
          pendingDeleteSubtask
            ? `Are you sure you want to delete "${pendingDeleteSubtask.title}"?\nThis removal takes effect when you click Save Changes.`
            : ''
        }
        confirmLabel="Delete Subtask"
        cancelLabel="Cancel"
        danger
        onConfirm={() => {
          if (pendingDeleteSubtask !== null) {
            const idx = pendingDeleteSubtask.index;
            setEditSubtasks((prev) => prev.filter((_, i) => i !== idx));
          }
          setPendingDeleteSubtask(null);
        }}
        onCancel={() => setPendingDeleteSubtask(null)}
      />

      {/* Delete Task Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!savingDelete) setDeleteOpen(false);
        }}
        title="Delete Task"
        closeOnBackdropClick={!savingDelete}
        dismissible={!savingDelete}
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Select one or more current tasks to remove. Saved historical records remain preserved.
          </p>

          <ul className="space-y-2">
            {activeTasks.map((task) => {
              const checked = selectedDeleteIds.includes(task.id);
              return (
                <li key={task.id}>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-border bg-bg px-3 py-2 hover:bg-surface-2">
                    <input
                      type="checkbox"
                      disabled={savingDelete}
                      checked={checked}
                      onChange={(e) => {
                        setDeleteError(null);
                        setSelectedDeleteIds((prev) =>
                          e.target.checked
                            ? [...prev, task.id]
                            : prev.filter((id) => id !== task.id)
                        );
                      }}
                      className="h-4 w-4"
                    />
                    <span className="font-medium text-text">{task.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>

          {deleteError && (
            <p role="alert" className="text-sm font-medium text-danger">
              {deleteError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={savingDelete}
              onClick={() => {
                if (!savingDelete) setDeleteOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" disabled={savingDelete} onClick={handleRequestDelete}>
              Delete Task
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={selectedDeleteIds.length === 1 ? 'Delete Task?' : 'Delete Tasks?'}
        message={
          singleDeleteTask
            ? `Are you sure you want to delete "${singleDeleteTask.name}"?\nThis action cannot be undone. Saved history will remain preserved.`
            : `Are you sure you want to delete ${selectedDeleteIds.length} selected tasks?\nThis action cannot be undone. Saved history will remain preserved.`
        }
        confirmLabel={selectedDeleteIds.length === 1 ? 'Delete Task' : 'Delete Tasks'}
        cancelLabel="Cancel"
        loadingLabel="Deleting..."
        danger
        loading={savingDelete}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!savingDelete) setConfirmDeleteOpen(false);
        }}
      />
    </section>
  );
}

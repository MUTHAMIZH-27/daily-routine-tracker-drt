import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import type { SubtaskStateMap, TaskItem, TaskProgressRecord } from '../../types/drt';
import { TaskCard } from './TaskCard';

interface SortableTaskListProps {
  tasks: TaskItem[];
  currentTrackingDate: string;
  todayProgress: Record<string, TaskProgressRecord>;
  onSave: (
    taskId: string,
    ownValue: number,
    subtaskStates: SubtaskStateMap,
    confirmLargeEntry: boolean
  ) => Promise<void>;
  onReorder: (orderedIds: string[]) => Promise<void>;
}

export function SortableTaskList({
  tasks,
  currentTrackingDate,
  todayProgress,
  onSave,
  onReorder
}: SortableTaskListProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 }
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 100, tolerance: 5 }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    if (!over || active.id === over.id) return;

    const oldIndex = tasks.findIndex((t) => t.id === active.id);
    const newIndex = tasks.findIndex((t) => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(tasks, oldIndex, newIndex).map((t) => t.id);
    void onReorder(reordered);
  }

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      autoScroll={{ threshold: { x: 0.1, y: 0.15 }, acceleration: 12 }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-4">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              currentTrackingDate={currentTrackingDate}
              savedRecord={todayProgress[task.id]}
              onSave={onSave}
            />
          ))}
        </div>
      </SortableContext>

      <DragOverlay>
        {activeTask ? (
          <div className="shadow-xl rounded-2xl">
            <TaskCard
              task={activeTask}
              currentTrackingDate={currentTrackingDate}
              savedRecord={todayProgress[activeTask.id]}
              onSave={onSave}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

'use client';

import type { ReactNode } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';

/** Drag-to-reorder list in the Linear list style. onReorder gets the new order. */
export function SortableList<T extends { id: string }>({ items, onReorder, row, label }: { items: T[]; onReorder: (next: T[]) => void; row: (item: T, index: number) => ReactNode; label: (item: T) => string }) {
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        const ids = items.map((i) => i.id);
        onReorder(arrayMove(items, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
    };
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                    {items.map((item, i) => <Row key={item.id} id={item.id} label={label(item)}>{row(item, i)}</Row>)}
                </ul>
            </SortableContext>
        </DndContext>
    );
}

function Row({ id, label, children }: { id: string; label: string; children: ReactNode }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    return (
        <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-center gap-3 bg-raised/50 px-3 py-2.5 text-13 ${isDragging ? 'relative z-10 bg-raised-hover shadow-pop' : ''}`}>
            <button {...attributes} {...listeners} aria-label={`Drag ${label}`} className="cursor-grab text-fg-4 hover:text-fg-2 active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
            {children}
        </li>
    );
}

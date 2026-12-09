export const TASK_STATUSES = ['WAITING', 'ASSIGNED', 'DONE', 'CANCELLED', 'CLOSED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

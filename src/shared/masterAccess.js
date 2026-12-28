/** Master One has two halves, each with its own View and Edit in Access Control. */
export const canOpenMasters = (can) =>
  can('masters:products:read') ||
  can('masters:products:write') ||
  can('masters:people:read') ||
  can('masters:people:write') ||
  can('*');

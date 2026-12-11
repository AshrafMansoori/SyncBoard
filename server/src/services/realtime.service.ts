import type { Response } from "express";

type BoardEvent =
  | { type: "board.changed"; projectId: string }
  | { type: "presence.changed"; projectId: string; viewers: BoardViewer[] }
  | { type: "access.revoked"; projectId: string };

export interface BoardViewer {
  id: string;
  name: string;
}

interface Connection {
  user: BoardViewer;
  response: Response;
}

const connections = new Map<string, Set<Connection>>();

function send(response: Response, event: BoardEvent) {
  if (!response.writableEnded) {
    response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  }
}

function viewersFor(projectId: string): BoardViewer[] {
  const viewers = new Map<string, BoardViewer>();
  for (const connection of connections.get(projectId) ?? []) {
    viewers.set(connection.user.id, connection.user);
  }
  return [...viewers.values()];
}

function publishPresence(projectId: string) {
  const event: BoardEvent = {
    type: "presence.changed",
    projectId,
    viewers: viewersFor(projectId),
  };
  for (const connection of connections.get(projectId) ?? []) {
    send(connection.response, event);
  }
}

export function publishBoardChange(projectId: string) {
  const event: BoardEvent = { type: "board.changed", projectId };
  for (const connection of connections.get(projectId) ?? []) {
    send(connection.response, event);
  }
}

export function subscribeToBoard(
  projectId: string,
  user: BoardViewer,
  response: Response,
) {
  let room = connections.get(projectId);
  if (!room) {
    room = new Set();
    connections.set(projectId, room);
  }

  const connection = { user, response };
  room.add(connection);
  send(response, {
    type: "presence.changed",
    projectId,
    viewers: viewersFor(projectId),
  });
  publishPresence(projectId);

  return () => {
    const activeRoom = connections.get(projectId);
    if (!activeRoom?.delete(connection)) return;
    if (activeRoom.size === 0) connections.delete(projectId);
    publishPresence(projectId);
  };
}

export function revokeBoardAccess(projectId: string, userId: string) {
  const room = connections.get(projectId);
  if (!room) return;
  for (const connection of [...room]) {
    if (connection.user.id === userId) {
      send(connection.response, { type: "access.revoked", projectId });
      connection.response.end();
    }
  }
}

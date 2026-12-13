import asyncio

from fastapi import WebSocket


class CareChatConnectionManager:
    """
    In-memory WebSocket manager for a single backend process.
    """

    def __init__(self):
        self.active_connections: dict[int, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, conversation_id: int, websocket: WebSocket):
        async with self._lock:
            self.active_connections.setdefault(
                conversation_id, set()
            ).add(websocket)

    async def disconnect(self, conversation_id: int, websocket: WebSocket):
        async with self._lock:
            connections = self.active_connections.get(conversation_id)

            if connections is None:
                return

            connections.discard(websocket)

            if not connections:
                self.active_connections.pop(conversation_id, None)

    async def broadcast(self, conversation_id: int, event: dict):
        async with self._lock:
            connections = list(
                self.active_connections.get(conversation_id, set())
            )

        failed = []

        for websocket in connections:
            try:
                await websocket.send_json(event)
            except Exception:
                failed.append(websocket)

        for websocket in failed:
            await self.disconnect(conversation_id, websocket)


manager = CareChatConnectionManager()

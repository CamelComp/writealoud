from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.logging import get_logger

router = APIRouter(tags=["websocket"])
log = get_logger(__name__)


@router.websocket("/ws/echo")
async def ws_echo(websocket: WebSocket) -> None:
    """Test WebSocket: echoes back every message it receives (text or binary)."""
    await websocket.accept()
    log.info("ws_connected", path="/ws/echo")
    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                break
            if (text := message.get("text")) is not None:
                await websocket.send_text(text)
            elif (data := message.get("bytes")) is not None:
                await websocket.send_bytes(data)
    except WebSocketDisconnect:
        pass
    finally:
        log.info("ws_disconnected", path="/ws/echo")

import { createHash } from "node:crypto";
import {
  AccessToken,
  RoomServiceClient,
  ServerError,
  TrackSource,
} from "livekit-server-sdk";
import { HOST_ATTRIBUTE } from "../model";

// 同じ Room の視聴者にも見えるため、会員 ID と表示名は LiveKit に渡さない。
export function participantIdentity(eventId: string, userId: string) {
  return createHash("sha256")
    .update(`${eventId}:${userId}`)
    .digest("base64url");
}

export function permissions(
  host: boolean,
  presenting: boolean,
  hostCanShare = false,
) {
  const sources: TrackSource[] = [];
  if (host || presenting) sources.push(TrackSource.MICROPHONE);
  if (presenting || (host && hostCanShare))
    sources.push(TrackSource.SCREEN_SHARE);
  return {
    canPublish: sources.length > 0,
    canPublishSources: sources,
    canSubscribe: true,
    canPublishData: true,
  };
}

function rooms() {
  const url = process.env.LIVEKIT_API_URL;
  if (!url) throw new Error("LIVEKIT_API_URL is missing");
  return new RoomServiceClient(
    url,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
    {
      requestTimeout: 6,
    },
  );
}

// 退出済みの登壇者の強制終了や、空室タイムアウト後のイベント終了は許可する。
async function allowAbsent(action: Promise<unknown>, optional: boolean) {
  try {
    await action;
  } catch (error) {
    if (optional && error instanceof ServerError && error.code === "not_found")
      return;
    throw error;
  }
}

export const media = {
  async open(eventId: string) {
    await rooms().createRoom({
      name: eventId,
      emptyTimeout: 3600,
      departureTimeout: 300,
    });
  },
  close(eventId: string) {
    return allowAbsent(rooms().deleteRoom(eventId), true);
  },
  update(
    eventId: string,
    userId: string,
    host: boolean,
    presenting: boolean,
    optional = false,
    hostCanShare = false,
  ) {
    return allowAbsent(
      rooms().updateParticipant(eventId, participantIdentity(eventId, userId), {
        permission: permissions(host, presenting, hostCanShare),
        // 視聴者にはこの Room での役割だけを伝える。権限判定は常に DB 側で行う。
        attributes: { [HOST_ATTRIBUTE]: host ? "true" : "" },
      }),
      optional,
    );
  },
  async ticket(eventId: string, userId: string | null) {
    const url = process.env.LIVEKIT_WS_URL;
    if (!url) throw new Error("LIVEKIT_WS_URL is missing");
    // auto_create を無効にしているため、空室で消えた Room も入室時に再作成する。
    await media.open(eventId);
    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity:
          userId === null
            ? `view:${crypto.randomUUID()}`
            : participantIdentity(eventId, userId),
        ttl: 60,
      },
    );
    // 入室用 JWT に登壇権限を残さず、接続後にサーバーから最新の権限を付与する。
    token.addGrant({
      room: eventId,
      roomJoin: true,
      ...permissions(false, false),
      canPublishData: userId !== null,
    });
    return { token: await token.toJwt(), url };
  },
};

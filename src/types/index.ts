export type ParticipantRole = "host" | "cohost" | "speaker" | "listener";

export interface User {
  _id: string;
  id?: string;
  username: string;
  displayName: string;
  email?: string;
  bio?: string;
}

export interface Participant {
  user: User;
  role: ParticipantRole;
  micOn: boolean;
  handRaised: boolean;
  joinedAt: string;
}

export interface JoinRequest {
  _id: string;
  user: User;
  requestedAt: string;
  status: "pending" | "approved" | "denied";
}

export interface Space {
  _id: string;
  title: string;
  topic: string;
  host: User;
  participants: Participant[];
  inviteOnly: boolean;
  invitedUsers: User[];
  joinRequests: JoinRequest[];
  status: "live" | "ended" | "scheduled";
  recordingEnabled: boolean;
  livekitRoomName: string;
  startedAt: string;
}

export interface FriendRequest {
  from: User;
  sentAt: string;
}

import { PROFILE_AVATARS } from "@/constants/profile-avatars";

export function getProfileAvatar(value: unknown) {
  const avatar = PROFILE_AVATARS.find(({ id }) => id === value);
  return avatar ? { ...avatar, src: `/illustrations/avatars/${avatar.id}.webp` } : null;
}

/* The OFFICIAL PrepHub account (blue tick).
   - It is not a student and has no login. It is the fixed id "prephub", used as the second person in a normal direct-message
     conversation: dms/{studentUid_prephub}. So the student app reuses the same Chats, unread badge and reply box as student-to-student chat.
   - Only an admin can create officialAccounts/prephub (the document that says the account is real and verified) and only an admin
     can send as it. Firestore rules enforce this (see firestore.rules); this file only decides how it LOOKS. */
import { LOGO } from "./app.js";

export const OFFICIAL_UID = "prephub";
export const OFFICIAL_NAME = "PrepHub";
export const OFFICIAL_KEEP = 30 * 86400000;   // official messages stay 30 days (class and student chats clear after 7)
export const isOfficial = (uid) => uid === OFFICIAL_UID;

// The blue verified tick (scalloped badge + white check), sized with the text it sits next to.
export const TICK = '<svg class="vtick" viewBox="0 0 24 24" role="img" aria-label="Verified"><g fill="currentColor"><rect x="3.600" y="3.600" width="16.800" height="16.800" rx="5"/><rect x="3.600" y="3.600" width="16.800" height="16.800" rx="5" transform="rotate(45 12 12)"/></g><path d="M7.800 12.300l2.800 2.800 5.600-5.900" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Round PrepHub logo in place of a profile picture.
export const officialAvatar = (cls = "av") => `<span class="${cls} offav" data-official="1">${LOGO}</span>`;

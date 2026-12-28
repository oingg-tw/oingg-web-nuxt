import type { Auth } from 'firebase/auth'

// firebase.client.ts 建的那一個 Auth：登入、登出都用這個
export function useFirebaseAuth() {
  return useNuxtApp().$firebaseAuth as Auth
}

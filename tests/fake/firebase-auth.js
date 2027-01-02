// stand-in for Firebase in tests: one shared "server" in localStorage. localStorage.FAKE_OFF = "1" cuts the internet.
export const getAuth = () => ({});
export const signInAnonymously = async () => { if (localStorage.FAKE_OFF) throw new Error("auth/network-request-failed"); let u = sessionStorage.FUID; if (!u) u = sessionStorage.FUID = "u" + Math.random().toString(36).slice(2); return { user: { uid: u } }; };

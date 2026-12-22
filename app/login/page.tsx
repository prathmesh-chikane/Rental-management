"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Login page (full-bleed photo background, text left, form right)
//
// Logic tasach aahe, badlaaycha nahi:
//   POST /auth/login -> token localStorage madhe "access_token" -> /dashboard
//
// Setup: sunset photo la public/login-hero.png madhe theva.
// Layout:
//   - Desktop: dava bhag = brand text (photo var), ujva bhag = white login card
//   - Mobile: fakt login card (photo background var)
// =============================================================================

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    AlertCircle,
    ArrowRight,
    Eye,
    EyeOff,
    Home,
    Loader2,
    Lock,
    Mail,
    ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth-store";

const HERO_IMAGE = "/login-hero.png";

const LOGIN_STYLES = `
@keyframes lg-rise {
  from { opacity: 0; transform: translateY(14px); }
  to   { opacity: 1; transform: translateY(0); }
}
.lg-rise { animation: lg-rise 600ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .lg-rise { animation: none; }
}
`;

const inputClass =
    "h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-violet-300 focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100";

export default function LoginPage() {
    const router = useRouter();
    const setUser = useAuthStore((state) => state.setUser);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false); // password dakhva / lapva
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const res = await api.post<{
                access_token?: string;
                accessToken?: string;
                user?: {
                    id?: string;
                    name?: string;
                    email?: string;
                    role?: string;
                };
            }>("/auth/login", { email, password });

            const token = res.access_token || res.accessToken;

            if (!token) {
                throw new Error("Token not received");
            }

            // Save access token
            localStorage.setItem("access_token", token);

            const user = res.user;

            if (!user) {
                throw new Error("User details not received");
            }

            // Save user details
            localStorage.setItem("user", JSON.stringify(user));
            setUser(user);

            // Role-based dashboard redirect
            if (user.role === "superadmin") {
                router.push("/superadmin/dashboard");
            } else if (user.role === "tenant") {
                router.push("/tenant-dashboard");
            } else {
                router.push("/dashboard");
            }

        } catch (err: unknown) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Invalid email or password"
            );
        } finally {
            setLoading(false);
        }
    };
    
    return (
        <div
            className="relative grid min-h-screen overflow-hidden bg-cover bg-center lg:grid-cols-2"
            style={{ backgroundImage: `url(${HERO_IMAGE})` }}
        >
            <style>{LOGIN_STYLES}</style>

            {/* Logo + text sathi halka white overlay (leaves var text vachvayla) */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/30 via-white/5 to-transparent"
            />

            {/* ===================== LEFT: brand text (desktop only) ===================== */}
            <aside className="relative hidden lg:flex lg:flex-col lg:p-14">
                {/* Logo */}
                {/* <div className="lg-rise flex items-center gap-3">
                    <Home className="h-14 w-14 text-violet-700" strokeWidth={2} />
                </div> */}

                {/* Headline */}
                <div className="lg-rise mt-10 ml-24 max-w-xl">
                    <h2 className="text-3xl font-bold leading-[1.15] tracking-tight text-slate-700">
                        Manage Your Properties Smarter with{" "}
                        <span className="text-orange-500">Complete Control.</span>
                    </h2>
                    <p className="mt-2 text-base leading-relaxed text-slate-600">
                        Stay organized and keep track of your rental business with ease.
                    </p>
                </div>
            </aside>

            {/* ===================== RIGHT: login card ===================== */}

            <main className="relative flex items-center justify-center px-4 py-12 sm:px-8">
                <div className="lg-rise relative w-full max-w-[26rem]">
                    <div
                        className="rounded-3xl bg-white px-8 py-6 sm:p-8"
                        style={{
                            boxShadow:
                                "rgba(0, 0, 0, 0.25) 0px 54px 55px, rgba(0, 0, 0, 0.12) 0px -12px 30px, rgba(0, 0, 0, 0.12) 0px 4px 6px, rgba(0, 0, 0, 0.17) 0px 12px 13px, rgba(0, 0, 0, 0.09) 0px -3px 5px",
                        }}
                    >

                        {/* Mobile Logo */}
                        <div className="mb-6 flex items-center gap-3 lg:hidden">
                            <Home className="h-10 w-10 text-violet-700" strokeWidth={2} />
                            <span className="text-base font-bold text-slate-900">
                                Rental Management
                            </span>
                        </div>

                        {/* Welcome Heading */}
                        <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold tracking-tight text-slate-900">
                            <Home className="h-6 w-6 shrink-0 text-violet-600" strokeWidth={2.2} />
                            Welcome back
                        </h1>

                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                            Sign in to your admin account to manage properties, tenants and payments.
                        </p>

                        <form onSubmit={handleLogin} className="mt-8 space-y-5">

                            {/* Error Message */}
                            {error && (
                                <div
                                    role="alert"
                                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700"
                                >
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    {error}
                                </div>
                            )}

                            {/* Email */}
                            <div>
                                <label
                                    htmlFor="email"
                                    className="block text-xs font-semibold text-slate-800"
                                >
                                    Email address
                                </label>

                                <div className="relative mt-2">
                                    <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        autoComplete="email"
                                        placeholder="you@company.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            {/* Password */}
                            <div>
                                <label
                                    htmlFor="password"
                                    className="block text-xs font-semibold text-slate-800"
                                >
                                    Password
                                </label>

                                <div className="relative mt-2">
                                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

                                    <input
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        required
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className={`${inputClass} pr-12`}
                                    />

                                    {/* Toggle Password Visibility */}
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-700"
                                    >
                                        {showPassword ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Sign In Button */}
                            <Button
                                type="submit"
                                disabled={loading}
                                className="group h-12 w-full gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-violet-600 text-sm font-semibold text-white shadow-lg shadow-violet-600/35 transition-all hover:from-violet-800 hover:to-violet-700 disabled:opacity-70"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Signing in...
                                    </>
                                ) : (
                                    <>
                                        Sign in
                                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                                    </>
                                )}
                            </Button>
                        </form>

                        {/* Security Footer */}
                        <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-200 pt-6 text-xs text-slate-600">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                            Your data is protected with industry-standard encryption.
                        </div>

                    </div>
                </div>
            </main>
        </div>
    );
}
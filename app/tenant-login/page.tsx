"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth-store";

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100";

export default function TenantLoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [tab, setTab] = useState<"login" | "register">("login");

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register state
  const [reg, setReg] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    phone: "",
    emergencyContact: "",
    propertyName: "Greenfield Heights",
    propertyId: "",
    unit: "Flat 101",
    wing: "",
    aadhaarNumber: "",
    notes: "",
  });
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);
  const [properties, setProperties] = useState<
    Array<{ _id?: string; id?: string; name?: string; title?: string }>
  >([]);
  const [units, setUnits] = useState<
    Array<{
      _id?: string;
      id?: string;
      unitNumber?: string;
      name?: string;
      propertyId?: string;
      propertyName?: string;
      status?: string;
    }>
  >([]);

  useEffect(() => {
    if (tab !== "register") return;
    api
      .get<Array<{ _id?: string; id?: string; name?: string; title?: string }>>(
        "/properties",
      )
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setProperties(list);
        if (list.length > 0) {
          setReg((prev) =>
            prev.propertyId ? prev : { ...prev, propertyId: list[0]._id || list[0].id || "", propertyName: list[0].name || list[0].title || "" },
          );
        }
      })
      .catch(() => {});
  }, [tab]);

  useEffect(() => {
    if (tab !== "register" || !reg.propertyId || properties.length === 0) {
      void Promise.resolve().then(() => setUnits([]));
      return;
    }
    const selectedProp = properties.find((p) => (p._id || p.id) === reg.propertyId);
    const propId = selectedProp?._id || selectedProp?.id;
    if (!propId) {
      void Promise.resolve().then(() => setUnits([]));
      return;
    }
    api
      .get<
        Array<{
          _id?: string;
          id?: string;
          unitNumber?: string;
          name?: string;
          status?: string;
        }>
      >(`/properties/${propId}/units`)
      .then((data) => {
        setUnits(Array.isArray(data) ? data : []);
      })
      .catch(() => setUnits([]));
  }, [tab, reg.propertyId, properties]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{
        access_token?: string;
        accessToken?: string;
        user?: { id?: string; name?: string; email?: string; role?: string };
      }>("/auth/login", { email, password });

      const token = res.access_token || res.accessToken;
      if (!token) throw new Error("Token not received");

      if (res.user?.role && res.user.role !== "tenant") {
        throw new Error(
          "Please use Admin Login for admin/superadmin accounts.",
        );
      }

      localStorage.setItem("access_token", token);
      if (res.user) {
        localStorage.setItem("user", JSON.stringify(res.user));
        setUser(res.user);
      }

      router.replace("/tenant-dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (reg.password !== reg.confirmPassword) {
      setError("Password and Confirm Password do not match");
      return;
    }
    setLoading(true);
    try {
      const { confirmPassword, ...payload } = reg;
      void confirmPassword;
      await api.post("/auth/register-tenant", payload);
      setRegistered(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Home className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Tenant Portal</h1>
            <p className="text-xs text-slate-500">
              Login or register for Admin approval
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError("");
              setRegistered(false);
            }}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              tab === "login"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tenant Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("register");
              setError("");
            }}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              tab === "register"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {tab === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Tenant Email"
                className={inputClass}
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                type={showLoginPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword((v) => !v)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                aria-label="Toggle password visibility"
              >
                {showLoginPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full bg-violet-600 text-white hover:bg-violet-700"
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Sign in to Tenant Dashboard
            </Button>
          </form>
        ) : registered ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
            <h2 className="font-semibold text-slate-900">
              Registration Submitted
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Admin approval is required brfore you can log in.Plase Wait...
            </p>
            <Button
              type="button"
              onClick={() => {
                setRegistered(false);
                setTab("login");
              }}
              className="mt-4 w-full bg-violet-600 text-white hover:bg-violet-700"
            >
              Go to Login
            </Button>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="relative">
              <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                value={reg.name}
                onChange={(e) => setReg({ ...reg, name: e.target.value })}
                placeholder="Full Name"
                className={inputClass}
              />
            </div>
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                type="email"
                value={reg.email}
                onChange={(e) => setReg({ ...reg, email: e.target.value })}
                placeholder="Email Address"
                className={inputClass}
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                type={showRegPassword ? "text" : "password"}
                minLength={6}
                value={reg.password}
                onChange={(e) => setReg({ ...reg, password: e.target.value })}
                placeholder="Password (min 6 chars)"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowRegPassword((v) => !v)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                aria-label="Toggle password visibility"
              >
                {showRegPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                type={showConfirmPassword ? "text" : "password"}
                minLength={6}
                value={reg.confirmPassword}
                onChange={(e) =>
                  setReg({ ...reg, confirmPassword: e.target.value })
                }
                placeholder="Confirm Password"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="relative">
              <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                required
                value={reg.phone}
                onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                placeholder="Phone Number"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <Building2 className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                {properties.length > 0 ? (
                  <select
                    value={reg.propertyId}
                    onChange={(e) => {
                      const selected = properties.find((p) => (p._id || p.id) === e.target.value);
                      setReg({ ...reg, propertyId: e.target.value, propertyName: selected?.name || selected?.title || "", unit: "" });
                    }}
                    className={inputClass}
                  >
                    <option value="">Select Property</option>
                    {properties.map((p) => {
                      const pName = p.name || p.title || "";
                      return (
                        <option key={p._id || p.id || pName} value={p._id || p.id || ""}>
                          {pName}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    value={reg.propertyName}
                    onChange={(e) =>
                      setReg({ ...reg, propertyName: e.target.value })
                    }
                    placeholder="Property Name"
                    className={inputClass}
                  />
                )}
              </div>
              <div className="relative">
                <Home className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                {(() => {
                  const filteredUnits = units.filter(
                    (u) => u.status !== "occupied",
                  );
                  return (
                    <select
                      value={reg.unit}
                      onChange={(e) => setReg({ ...reg, unit: e.target.value })}
                      className={inputClass}
                    >
                      <option value="">
                        {filteredUnits.length > 0
                          ? "Select Available Unit"
                          : "No available units"}
                      </option>
                      {filteredUnits.map((u) => {
                        const uLabel = u.unitNumber || u.name || "";
                        return (
                          <option key={u._id || u.id || uLabel} value={uLabel}>
                            {uLabel}
                          </option>
                        );
                      })}
                    </select>
                  );
                })()}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                value={reg.wing}
                onChange={(e) => setReg({ ...reg, wing: e.target.value })}
                placeholder="Wing (e.g. A)"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100"
              />
              <input
                value={reg.aadhaarNumber}
                onChange={(e) =>
                  setReg({ ...reg, aadhaarNumber: e.target.value })
                }
                placeholder="Aadhaar Number"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100"
              />
            </div>
            <div className="relative">
              <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                value={reg.emergencyContact}
                onChange={(e) =>
                  setReg({ ...reg, emergencyContact: e.target.value })
                }
                placeholder="Emergency Contact"
                className={inputClass}
              />
            </div>
            <input
              value={reg.notes}
              onChange={(e) => setReg({ ...reg, notes: e.target.value })}
              placeholder="Notes (optional)"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full bg-violet-600 text-white hover:bg-violet-700"
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Submit Registration
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

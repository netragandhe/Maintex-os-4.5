import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { CLIENT_BRANDING, getPlanDisplayName } from "../../config/branding";
import { 
  Activity, 
  Gauge, 
  Zap, 
  ShieldCheck, 
  Cpu, 
  Layers, 
  TrendingUp, 
  Clock, 
  Users, 
  User,
  Award, 
  ArrowRight, 
  CheckCircle2, 
  Building2, 
  Sparkles, 
  ChevronDown, 
  Server, 
  BrainCircuit, 
  Check, 
  Flame, 
  Lock, 
  Eye,
  EyeOff,
  CreditCard,
  Boxes,
  MapPin,
  Phone,
  HelpCircle,
  AlertCircle,
  Mail,
  Factory
} from "lucide-react";
import "./landing.css";

import { useApp } from "../../context/AppContext";
import { useRole } from "../../context/RoleContext";
import { useMasterAdmin, DEFAULT_PLANS } from "../../context/MasterAdminContext";
import billingService from "../../services/billingService";
import authService from "../../services/authService";

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useApp();
  const { isAuthenticated, currentRole, login, loginWithCredentials, upgradePlan } = useRole();
  const { plans } = useMasterAdmin();

  const isExistingCompany = Boolean(
    isAuthenticated && (
      currentRole?.user?.tenant?.id || 
      currentRole?.user?.tenantId || 
      localStorage.getItem("maintenx_tenant_name")
    )
  );
  const currentCompanyName = currentRole?.user?.tenant?.name || currentRole?.user?.companyName || localStorage.getItem("maintenx_tenant_name") || "Your Company";
  const currentPlanName = currentRole?.user?.tenant?.plan || currentRole?.user?.plan || localStorage.getItem("maintenx_tenant_plan") || "Plant Pilot";

  // Demo Modal State
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [demoForm, setDemoForm] = useState({ name: "", email: "", plant: "" });

  // Plan Registration & Checkout Modal State
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [planModalError, setPlanModalError] = useState("");
  const [selectedPlan, setSelectedPlan] = useState({
    id: "pilot",
    name: "Plant Pilot",
    price: "$0",
    period: "/ 7 days",
    isFree: true
  });
  const [planForm, setPlanForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    company: "",
    planId: "pilot"
  });
  const [showPlanPassword, setShowPlanPassword] = useState(false);
  const [isSubmittingPlan, setIsSubmittingPlan] = useState(false);

  // Legal & Compliance Modal State
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState("privacy"); // "privacy" | "terms" | "compliance"

  const openLegalModal = (tab) => {
    setLegalModalTab(tab);
    setIsLegalModalOpen(true);
  };

  const handleOpenPlanModal = (plan) => {
    setSelectedPlan(plan);
    setPlanForm(prev => ({ ...prev, planId: plan.id }));
    setIsPlanModalOpen(true);
  };

  const handlePlanChange = (planId) => {
    const plansMap = {
      pilot: { id: "pilot", name: "Plant Pilot", price: "$0", period: "/ 7 days", isFree: true },
      starter: { id: "starter", name: "Individual Modules", price: "$1,499 CAD", period: "/ month", isFree: false },
      standard: { id: "standard", name: "Bundles", price: "$3,499 CAD", period: "/ month", isFree: false },
      enterprise: { id: "enterprise", name: "MaintenX OS Complete", price: "$5,499 CAD", period: "/ month", isFree: false }
    };
    const chosen = plansMap[planId] || plansMap.pilot;
    setSelectedPlan(chosen);
    setPlanForm(prev => ({ ...prev, planId }));
  };

  const handlePlanSubmit = async (e) => {
    e.preventDefault();

    // If user is already authenticated with a tenant, perform upgrade!
    if (isExistingCompany) {
      setIsSubmittingPlan(true);
      try {
        if (upgradePlan) {
          await upgradePlan(selectedPlan.id || "standard");
        } else {
          await billingService.upgradePlan(selectedPlan.id || "standard");
        }
        addToast(`Subscription successfully upgraded to ${getPlanDisplayName(selectedPlan.name)}! All entitled modules are now unlocked.`, "success");
        setIsPlanModalOpen(false);
        navigate("/admin/console");
      } catch (err) {
        console.error("Upgrade error:", err);
        const errMsg = err?.response?.data?.message || err?.message || "Failed to upgrade subscription. Please try again.";
        addToast(errMsg, "destructive");
      } finally {
        setIsSubmittingPlan(false);
      }
      return;
    }

    const companyName = planForm.company.trim();
    const ownerName = planForm.name.trim();
    const ownerEmail = planForm.email.trim();
    const ownerPhone = planForm.phone.trim();
    const password = planForm.password.trim();

    if (!companyName || !ownerName || !ownerEmail || !password) {
      addToast("Company name, company owner name, email, and password are required", "warning");
      return;
    }

    if (password.length < 6) {
      addToast("Password must be at least 6 characters", "warning");
      return;
    }

    setIsSubmittingPlan(true);
    setPlanModalError("");
    try {
      // 1. Provision Tenant & Company Owner directly in PostgreSQL with hashed password
      await authService.register({
        name: companyName,
        admin: ownerName,
        adminEmail: ownerEmail,
        adminPhone: ownerPhone,
        password: password,
        subscription: selectedPlan.name,
      });

      // 2. Log in with newly created credentials
      if (loginWithCredentials) {
        await loginWithCredentials(ownerEmail, password);
      } else if (login) {
        login("admin");
      }

      addToast(
        selectedPlan?.isFree
          ? `Account created for ${ownerName}! Welcome to PlanForge.`
          : `Account created on Trial for ${ownerName}. Complete payment to activate ${getPlanDisplayName(selectedPlan.name)}.`,
        "success"
      );
      setIsPlanModalOpen(false);
      setPlanModalError("");
      setPlanForm({ name: "", email: "", phone: "", password: "", company: "", planId: "pilot" });
      setShowPlanPassword(false);
      navigate(selectedPlan?.isFree ? "/admin/console" : "/pricing");
    } catch (err) {
      console.error("Registration error:", err);
      const errMsg = err?.response?.data?.message || err?.message || "Failed to register company. Please try again.";
      setPlanModalError(errMsg);
      addToast(errMsg, "destructive");
    } finally {
      setIsSubmittingPlan(false);
    }
  };

  const handleDemoSubmit = async (e) => {
    e.preventDefault();
    const userName = demoForm.name.trim();
    const userEmail = demoForm.email.trim();
    const plantName = demoForm.plant.trim();
    if (!userName || !userEmail) return;

    const apiBase = import.meta.env.VITE_API_URL || "https://maintenex-ox-backend-production.up.railway.app/api/v1";
    try {
      const res = await fetch(`${apiBase}/public/demo-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: userName, email: userEmail, plantName })
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.message || "Failed to submit demo request");
      }
      addToast(`Thank you, ${userName}! Your demo request has been submitted. Our team will contact you shortly.`, "success");
      setIsDemoModalOpen(false);
      setDemoForm({ name: "", email: "", plant: "" });
    } catch (err) {
      addToast(err.message || "Could not submit demo request. Please try again.", "error");
    }
  };

  const handleLaunchApp = () => {
    if (isAuthenticated) {
      navigate(currentRole?.defaultRoute || "/dashboard");
    } else {
      navigate("/login");
    }
  };

  const handleNavClick = (route, sectionId) => {
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    navigate(route);
    if (sectionId === "home") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  // Live Telemetry Simulation for HUD
  const [liveBpm, setLiveBpm] = useState(582);
  const [liveYield, setLiveYield] = useState(99.4);

  useEffect(() => {
    const interval = setInterval(() => {
      setLiveBpm(prev => 580 + Math.floor(Math.random() * 8) - 3);
      setLiveYield(prev => +(99.3 + Math.random() * 0.3).toFixed(1));
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  // Sync scroll with route and clean any malformed hash
  useEffect(() => {
    if (window.location.href.includes("//#") || window.location.hash.includes("//")) {
      window.history.replaceState(null, "", window.location.pathname || "/");
    }

    const path = location.pathname;
    if (path === "/features") {
      document.getElementById("features")?.scrollIntoView({ behavior: "smooth" });
    } else if (path === "/why-us") {
      document.getElementById("why-us")?.scrollIntoView({ behavior: "smooth" });
    } else if (path === "/pricing") {
      document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
    } else if (path === "/contact") {
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
    } else if (path === "/" || path === "/landing" || path === "/home") {
      if (window.location.hash) {
        window.history.replaceState(null, "", "/");
      }
    }
  }, [location.pathname]);

  return (
    <div className="landing-root">
      {/* --------------------------------------------------------- */}
      {/* 1. Header Navigation                                      */}
      {/* --------------------------------------------------------- */}
      <nav className="landing-nav">
        <div className="landing-nav-container">
          {/* Client Branding Logo */}
          <div 
            className="landing-brand-logo" 
            onClick={() => handleNavClick("/", "home")}
            style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
          >
            {CLIENT_BRANDING.logoUrl ? (
              <div
                style={{
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0
                }}
              >
                <img
                  src={CLIENT_BRANDING.logoUrl}
                  alt={CLIENT_BRANDING.companyName}
                  style={{
                    height: "32px",
                    maxWidth: "58px",
                    objectFit: "contain"
                  }}
                />
              </div>
            ) : null}
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <span
                style={{
                  fontSize: "15px",
                  fontWeight: 900,
                  letterSpacing: "-0.3px",
                  color: "var(--text-primary, #261603)",
                  lineHeight: 1.1
                }}
              >
                {CLIENT_BRANDING.primaryName} <span style={{ color: "#B27E33" }}>{CLIENT_BRANDING.accentName}</span>
              </span>
              <span
                style={{
                  fontSize: "8px",
                  color: "var(--text-muted, #8C7B6E)",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  lineHeight: 1,
                  marginTop: "2px"
                }}
              >
                {CLIENT_BRANDING.tagline.toUpperCase()}
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <ul className="landing-nav-links">
            <li><span onClick={() => handleNavClick("/", "home")} className="landing-nav-link">Home</span></li>
            <li><span onClick={() => handleNavClick("/features", "features")} className="landing-nav-link">Features</span></li>
            <li><span onClick={() => handleNavClick("/why-us", "why-us")} className="landing-nav-link">Why Us</span></li>
            <li><span onClick={() => handleNavClick("/pricing", "pricing")} className="landing-nav-link">Pricing</span></li>
            <li><span onClick={() => handleNavClick("/contact", "contact")} className="landing-nav-link">Contact</span></li>
          </ul>

          {/* Right Actions */}
          <div className="landing-nav-actions">
            <button 
              onClick={() => setIsDemoModalOpen(true)} 
              className="landing-btn-demo"
            >
              Request a Demo
            </button>
            <button 
              onClick={handleLaunchApp} 
              className="landing-btn-login"
            >
              {isAuthenticated ? "Enter Console" : "Login"}
            </button>
          </div>
        </div>
      </nav>

      {/* --------------------------------------------------------- */}
      {/* 2. Hero Section (Split Layout with 4 Stats)               */}
      {/* --------------------------------------------------------- */}
      <section id="home" className="saas-hero-section">
        <div className="saas-hero-grid">
          {/* Left Hero Column */}
          <div>
            <div className="saas-pill-badge">
              <Sparkles size={13} color="#B27E33" />
              <span>ALL-IN-ONE SMART MANUFACTURING CLOUD</span>
            </div>

            <h1 className="saas-hero-title">
              {CLIENT_BRANDING.companyName} —
              <span className="saas-hero-gradient-text"> Manufacturing Operating System</span>
            </h1>

            <p className="saas-hero-desc">
              One Operating System for Your Entire Factory. Connect shop-floor machines, automate inline CCP quality quarantine, and govern shift recovery with authorized AI.
            </p>

            {/* 4 Quick Stat Badges in a Horizontal Row */}
            <div className="saas-hero-stats-row">
              <div className="saas-stat-item">
                <div className="saas-stat-icon-wrap">
                  <Activity size={15} />
                </div>
                <div className="saas-stat-value">{liveBpm} <span style={{ fontSize: "11px", color: "#6B5B4E" }}>BPM</span></div>
                <div className="saas-stat-label">Rotary Speed</div>
              </div>

              <div className="saas-stat-item">
                <div className="saas-stat-icon-wrap">
                  <Cpu size={15} />
                </div>
                <div className="saas-stat-value">100+</div>
                <div className="saas-stat-label">Work Centers</div>
              </div>

              <div className="saas-stat-item">
                <div className="saas-stat-icon-wrap">
                  <Zap size={15} />
                </div>
                <div className="saas-stat-value">{liveYield}%</div>
                <div className="saas-stat-label">Telemetry Sync</div>
              </div>

              <div className="saas-stat-item">
                <div className="saas-stat-icon-wrap">
                  <BrainCircuit size={15} />
                </div>
                <div className="saas-stat-value">24/7</div>
                <div className="saas-stat-label">AI Recovery</div>
              </div>
            </div>
          </div>

          {/* Right Hero Column: Visual Smart Factory Image */}
          <div className="saas-hero-visual">
            <div className="saas-visual-frame">
              <img
                src="/assets/landing/hero_smart_factory.jpg"
                alt="PlanForge High-Speed Smart Manufacturing Factory"
                className="saas-visual-img"
              />

              {/* Floating Live Telemetry HUD */}
              <div className="hud-telemetry-pill">
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#0284C7", boxShadow: "0 0 8px #0284C7" }}></span>
                  <span style={{ fontSize: "10px", fontWeight: 800, color: "#0284C7", textTransform: "uppercase" }}>
                    SCADA Telemetry • Line 1
                  </span>
                </div>
                <div style={{ fontSize: "17px", fontWeight: 900, color: "#261603", fontFamily: "var(--font-mono)" }}>
                  {liveBpm} <span style={{ fontSize: "11px", color: "#6B5B4E" }}>BPM</span>
                </div>
                <div style={{ fontSize: "10px", color: "#059669", fontWeight: 700, marginTop: "1px" }}>
                  Optimal Pacing • Target: 600 BPM
                </div>
              </div>

              {/* Floating AI Governance HUD */}
              <div className="hud-ai-pill">
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px" }}>
                  <BrainCircuit size={13} color="#B27E33" />
                  <span style={{ fontSize: "10px", fontWeight: 800, color: "#B27E33", textTransform: "uppercase" }}>
                    AI Governance (Rule 18)
                  </span>
                </div>
                <div style={{ fontSize: "12px", fontWeight: 800, color: "#261603" }}>
                  Autonomous Reroute: Skid 2
                </div>
                <div style={{ fontSize: "10px", color: "#059669", fontWeight: 700 }}>
                  Lift: +1.8% Enterprise OEE
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Enterprise Industrial Integration Strip (Covers the gap with high-value proof) */}
        <div className="saas-trust-strip">
          <div className="saas-trust-container">
            <span className="saas-trust-title">
              <Cpu size={14} color="#B27E33" /> INDUSTRIAL PROTOCOLS & COMPLIANCE
            </span>
            <div className="saas-trust-badges">
              <div className="saas-trust-item">
                <Activity size={13} color="#B27E33" />
                <span>OPC-UA / MQTT 5.0</span>
              </div>
              <div className="saas-trust-item">
                <ShieldCheck size={13} color="#B27E33" />
                <span>FDA 21 CFR Part 11</span>
              </div>
              <div className="saas-trust-item">
                <Layers size={13} color="#B27E33" />
                <span>ISA-95 Level 3 MES</span>
              </div>
              <div className="saas-trust-item">
                <Boxes size={13} color="#B27E33" />
                <span>GS1-128 Lot Hold</span>
              </div>
              <div className="saas-trust-item">
                <Lock size={13} color="#B27E33" />
                <span>SOC 2 Type II Validated</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- */}
      {/* 3. Features Section (Compact, Beautiful & Content-Dense)  */}
      {/* --------------------------------------------------------- */}
      <section id="features" className="saas-features-section">
        <div className="saas-section-header">
          <div className="saas-pill-badge">
            <Cpu size={12} color="#B27E33" />
            <span>POWERFUL CAPABILITIES</span>
          </div>
          <h2 className="saas-section-title">
            Everything You Need to <span className="saas-title-accent">Manage Your Plant Operations</span>
          </h2>
          <p className="saas-section-subtitle">
            Comprehensive industrial tools designed specifically for modern high-speed autonomous shop-floors.
          </p>
        </div>

        <div className="saas-features-top-row">
          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><Gauge size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Plan</h3>
            <p className="saas-feature-desc">Schedule orders, manage capacity, and optimize workflows with dynamic APS.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><Activity size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Produce</h3>
            <p className="saas-feature-desc">Execute batches, track OEE, and log micro-stops directly at machine consoles.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><ShieldCheck size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Verify</h3>
            <p className="saas-feature-desc">Automate inline CCP quality quarantine and enforce specification limits.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><Activity size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Maintain</h3>
            <p className="saas-feature-desc">Manage assets, dispatch PM checklists, and track reliability analytics.</p>
          </div>
        </div>

        <div className="saas-features-bottom-row">
          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><Boxes size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Move</h3>
            <p className="saas-feature-desc">Track material movements, lots, and warehouse dispatching instantly.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><Users size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Manage People</h3>
            <p className="saas-feature-desc">Oversee shift schedules, labor standards, and operator access.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><TrendingUp size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Improve</h3>
            <p className="saas-feature-desc">Drive CI projects, RCA, CAPA, and track verified solutions for growth.</p>
          </div>

          <div className="saas-feature-card">
            <div className="saas-feature-header">
              <div className="saas-feature-icon-box"><BrainCircuit size={18} /></div>
            </div>
            <h3 className="saas-feature-name">Intelligence</h3>
            <p className="saas-feature-desc">Predictive insights, AI recovery, and automated anomaly alerts.</p>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- */}
      {/* 4. Why MaintenX OS Stands Out (Benefits Split Section)    */}
      {/* --------------------------------------------------------- */}
      <section id="why-us" className="saas-why-section">
        <div className="saas-why-grid">
          {/* Left Column: Heading & 6-Point Checklist */}
          <div>
            <div className="saas-pill-badge">
              <Award size={12} color="#B27E33" />
              <span>WHY PLANFORGE</span>
            </div>

            <h2 className="saas-section-title" style={{ textAlign: "left", margin: "12px 0 16px 0" }}>
              Why <span className="saas-title-accent">PlanForge</span> Stands Out
            </h2>

            <p style={{ fontSize: "15px", color: "var(--text-secondary, #6B5B4E)", lineHeight: 1.6, margin: 0 }}>
              Our industrial manufacturing platform is engineered to eliminate micro-stop losses, enforce strict regulatory compliance, and provide an uncompromising user experience for every shift role.
            </p>

            <div className="saas-why-checklist">
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Increase overall plant OEE visibility and tracking</span>
              </div>
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Save hours per week on manual shift paperwork & logs</span>
              </div>
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Sub-second SCADA OPC-UA & MQTT sensor synchronization</span>
              </div>
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Instant GS1-128 barcode lot & pallet quarantine holds</span>
              </div>
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Enforce FDA 21 CFR Part 11 audit trails & digital signatures</span>
              </div>
              <div className="saas-checklist-item">
                <div className="saas-checklist-icon"><Check size={14} strokeWidth={3} /></div>
                <span>Governed human-in-the-loop AI shift re-routing with supervisor sign-off</span>
              </div>
            </div>
          </div>

          {/* Right Column: 3 Metric Cards */}
          <div>
            <div className="saas-why-metrics-grid">
              <div className="saas-metric-box">
                <div className="saas-metric-value">Real-Time</div>
                <div className="saas-metric-title">Downtime Tracking</div>
              </div>
              <div className="saas-metric-box">
                <div className="saas-metric-value">Automated</div>
                <div className="saas-metric-title">Paperwork Savings</div>
              </div>
              <div className="saas-metric-box">
                <div className="saas-metric-value">High</div>
                <div className="saas-metric-title">CCP Intercept Rate</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- */}
      {/* 5. Pricing Section (4 Columns)                            */}
      {/* --------------------------------------------------------- */}
      <section id="pricing" className="saas-pricing-section">
        <div className="saas-section-header">
          <div className="saas-pill-badge">
            <Zap size={12} color="#B27E33" />
            <span>FLEXIBLE PRICING</span>
          </div>
          <h2 className="saas-section-title">
            Choose Your <span className="saas-title-accent">Perfect Plan</span>
          </h2>
          <p className="saas-section-subtitle">
            Tailored deployment options for manufacturing plants of all sizes.
          </p>
        </div>

        <div className="saas-pricing-grid">
          {((plans && plans.length > 0 ? plans.filter(p => p.status !== "Inactive") : null) || DEFAULT_PLANS).map((plan) => {
            const isPopular = Boolean(plan.isPopular || plan.name === "Bundles");
            const priceNum = Number(plan.priceMonthly ?? 0);
            const priceText = priceNum === 0 ? "$0" : `$${priceNum.toLocaleString()} ${plan.currency || "CAD"}`;
            const periodText = priceNum === 0 ? "/ 7 days" : "/ month";
            const subtitleText = plan.subtitle || (priceNum === 0 ? "Free 7-Day Evaluation" : `${plan.duration || "Unlimited"} Production`);
            const ctaBtnText = plan.ctaText || (priceNum === 0 ? "Start Free Pilot" : isPopular ? "Launch Bundles" : (plan.name || "").toLowerCase().includes("complete") ? "Contact Enterprise" : "Choose Modules");
            const rawFeatures = plan.features || [];
            const featuresList = Array.isArray(rawFeatures)
              ? rawFeatures
              : (typeof rawFeatures === "string" ? JSON.parse(rawFeatures) : []);

            return (
              <div key={plan.id || plan.name} className={`saas-price-card ${isPopular ? "popular-plan" : ""}`}>
                {isPopular && <div className="saas-popular-tag">MOST POPULAR</div>}
                <div>
                  <div className="saas-plan-header">
                    <h3 className="saas-plan-title">{getPlanDisplayName(plan.name)}</h3>
                    <div className="saas-plan-subtitle">{subtitleText}</div>
                    <div className="saas-plan-price-wrap">
                      <span className="saas-plan-price">{priceText}</span>
                      <span className="saas-plan-period">{periodText}</span>
                    </div>
                  </div>

                  <ul className="saas-plan-features" style={{ marginTop: "20px" }}>
                    {featuresList.map((feat, idx) => (
                      <li key={idx} className="saas-plan-feature-item">
                        <Check size={14} color={isPopular ? "#B27E33" : "#059669"} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenPlanModal({ 
                    id: String(plan.id || plan.name?.toLowerCase().replace(/\s+/g, '-')), 
                    name: plan.name, 
                    price: priceText, 
                    period: periodText, 
                    isFree: priceNum === 0 
                  })}
                  className="saas-plan-btn"
                >
                  {ctaBtnText}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* --------------------------------------------------------- */}
      {/* 6. Bottom CTA Banner                                      */}
      {/* --------------------------------------------------------- */}
      <section className="saas-cta-banner-section">
        <div className="saas-cta-banner-card">
          <div className="saas-pill-badge" style={{ background: "rgba(200, 149, 71, 0.2)", color: "#E2B670", border: "1px solid rgba(200, 149, 71, 0.4)" }}>
            <Sparkles size={12} color="#E2B670" />
            <span>READY FOR DEPLOYMENT</span>
          </div>

          <h2 className="saas-cta-title">
            Transform Your Manufacturing Today
          </h2>

          <p className="saas-cta-subtitle">
            Join leading food processing, packaging, and discrete manufacturers operating at peak OEE with PlanForge.
          </p>

          <button onClick={handleLaunchApp} className="saas-cta-btn">
            Launch PlanForge Now <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* --------------------------------------------------------- */}
      {/* 7. Multi-Column SaaS Footer                               */}
      {/* --------------------------------------------------------- */}
      <footer id="contact" className="saas-footer">
        <div className="saas-footer-container">
          <div className="saas-footer-grid">
            {/* Column 1: Brand Info */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                {CLIENT_BRANDING.logoUrl ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    <img
                      src={CLIENT_BRANDING.logoUrl}
                      alt={CLIENT_BRANDING.companyName}
                      style={{
                        height: "28px",
                        maxWidth: "50px",
                        objectFit: "contain"
                      }}
                    />
                  </div>
                ) : null}
                <span style={{ fontSize: "16px", fontWeight: 900, color: "#261603" }}>
                  {CLIENT_BRANDING.primaryName} <span style={{ color: "#B27E33" }}>{CLIENT_BRANDING.accentName}</span>
                </span>
              </div>
              <p style={{ fontSize: "13px", color: "var(--text-secondary, #6B5B4E)", lineHeight: 1.6, marginBottom: "18px" }}>
                Enterprise Manufacturing Execution System & SCADA Industrial Cloud for {CLIENT_BRANDING.companyName}.
              </p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "10px", fontWeight: 750, color: "#B27E33", background: "rgba(200, 149, 71, 0.1)", border: "1px solid rgba(200, 149, 71, 0.25)", padding: "2px 8px", borderRadius: "4px" }}>
                  CFIA HACCP
                </span>
                <span style={{ fontSize: "10px", fontWeight: 750, color: "#B27E33", background: "rgba(200, 149, 71, 0.1)", border: "1px solid rgba(200, 149, 71, 0.25)", padding: "2px 8px", borderRadius: "4px" }}>
                  SQF LEVEL 3
                </span>
                <span style={{ fontSize: "10px", fontWeight: 750, color: "#B27E33", background: "rgba(200, 149, 71, 0.1)", border: "1px solid rgba(200, 149, 71, 0.25)", padding: "2px 8px", borderRadius: "4px" }}>
                  21 CFR PART 11
                </span>
              </div>
            </div>

            {/* Column 2: Platform Modules */}
            <div>
              <div className="saas-footer-col-title">Platform Suite</div>
              <ul className="saas-footer-links">
                <li className="saas-footer-static-item">Shopfloor Operator HMI</li>
                <li className="saas-footer-static-item">Maintenance CMMS</li>
                <li className="saas-footer-static-item">Inline CCP Quality Gate</li>
                <li className="saas-footer-static-item">APS Dynamic Scheduler</li>
                <li className="saas-footer-static-item">Executive Control Tower</li>
              </ul>
            </div>

            {/* Column 3: Quick Navigation */}
            <div>
              <div className="saas-footer-col-title">Quick Links</div>
              <ul className="saas-footer-links">
                <li><span onClick={() => handleNavClick("/", "home")} className="saas-footer-link">Home Overview</span></li>
                <li><span onClick={() => handleNavClick("/features", "features")} className="saas-footer-link">Core Features</span></li>
                <li><span onClick={() => handleNavClick("/why-us", "why-us")} className="saas-footer-link">Why PlanForge</span></li>
                <li><span onClick={() => handleNavClick("/pricing", "pricing")} className="saas-footer-link">Subscription Pricing</span></li>
                <li onClick={() => setIsDemoModalOpen(true)} className="saas-footer-link">Schedule a Demo</li>
              </ul>
            </div>

            {/* Column 4: Contact & Facilities (only rendered when client config provides values) */}
            {(CLIENT_BRANDING.companyAddress || CLIENT_BRANDING.supportPhone || CLIENT_BRANDING.supportEmail || CLIENT_BRANDING.websiteUrl) ? (
              <div>
                <div className="saas-footer-col-title">Contact</div>
                {CLIENT_BRANDING.companyAddress ? (
                  <div className="saas-footer-contact-item">
                    <MapPin size={15} color="#B27E33" style={{ marginTop: "3px", flexShrink: 0 }} />
                    <span>{CLIENT_BRANDING.companyAddress}</span>
                  </div>
                ) : null}
                {CLIENT_BRANDING.supportPhone ? (
                  <div className="saas-footer-contact-item">
                    <Phone size={15} color="#B27E33" style={{ flexShrink: 0 }} />
                    <span>{CLIENT_BRANDING.supportPhone}</span>
                  </div>
                ) : null}
                {CLIENT_BRANDING.supportEmail ? (
                  <div className="saas-footer-contact-item">
                    <Mail size={15} color="#B27E33" style={{ flexShrink: 0 }} />
                    <span>{CLIENT_BRANDING.supportEmail}</span>
                  </div>
                ) : null}
                {CLIENT_BRANDING.websiteUrl ? (
                  <div className="saas-footer-contact-item">
                    <span>{CLIENT_BRANDING.websiteUrl}</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Full-Screen Edge-to-Edge Divider Line */}
        <div className="saas-footer-full-line" />

        <div className="saas-footer-container">
          {/* Footer Copyright Bottom Bar */}
          <div className="saas-footer-bottom">
            <div>© 2026 PlanForge. All rights reserved.</div>
            <div style={{ display: "flex", gap: "20px" }}>
              <span onClick={() => openLegalModal("privacy")} className="saas-legal-link">Privacy Policy</span>
              <span onClick={() => openLegalModal("terms")} className="saas-legal-link">Terms of Service</span>
              <span onClick={() => openLegalModal("compliance")} className="saas-legal-link">Compliance Disclosures</span>
            </div>
          </div>
        </div>
      </footer>

      {/* --------------------------------------------------------- */}
      {/* 8. Interactive Request a Demo Modal                       */}
      {/* --------------------------------------------------------- */}
      {isDemoModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            backgroundColor: "rgba(38, 22, 3, 0.6)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px"
          }}
          onClick={() => setIsDemoModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              border: "1.5px solid var(--accent-amber, #C89547)",
              borderRadius: "18px",
              padding: "32px",
              width: "100%",
              maxWidth: "480px",
              boxShadow: "0 24px 60px rgba(70, 45, 15, 0.25)",
              color: "var(--text-primary, #2B1D11)",
              position: "relative"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <span style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  PlanForge • Enterprise Walkthrough
                </span>
                <h3 style={{ fontSize: "20px", fontWeight: 850, color: "#2B1D11", margin: "4px 0 0 0" }}>
                  Schedule a Factory Demo
                </h3>
              </div>
              <button
                onClick={() => setIsDemoModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#9C8C7E",
                  fontSize: "20px",
                  cursor: "pointer",
                  padding: "4px 8px"
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: "13px", color: "#6B5B4E", lineHeight: 1.5, marginBottom: "20px" }}>
              See live SCADA telemetry, automated CCP quality holds, and predictive schedule recovery tailored to your production lines.
            </p>

            <form onSubmit={handleDemoSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Full name"
                  value={demoForm.name}
                  onChange={(e) => setDemoForm({ ...demoForm, name: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-main, #F6F3EE)",
                    border: "1px solid var(--border-subtle, #E8DDCF)",
                    color: "#2B1D11",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    outline: "none"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={demoForm.email}
                  onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-main, #F6F3EE)",
                    border: "1px solid var(--border-subtle, #E8DDCF)",
                    color: "#2B1D11",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    outline: "none"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#2B1D11", marginBottom: "6px" }}>
                  Plant / Company Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. North Processing Facility 04"
                  value={demoForm.plant}
                  onChange={(e) => setDemoForm({ ...demoForm, plant: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "var(--bg-main, #F6F3EE)",
                    border: "1px solid var(--border-subtle, #E8DDCF)",
                    color: "#2B1D11",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    outline: "none"
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                <button
                  type="button"
                  onClick={() => setIsDemoModalOpen(false)}
                  style={{
                    flex: 1,
                    padding: "10px",
                    borderRadius: "8px",
                    border: "1px solid #E8DDCF",
                    backgroundColor: "#FFFFFF",
                    color: "#6B5B4E",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="landing-btn-login"
                  style={{
                    flex: 2,
                    padding: "10px",
                    fontSize: "13px",
                    borderRadius: "8px",
                    justifyContent: "center"
                  }}
                >
                  Request Live Demo →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------- */}
      {/* 9. Plan Registration & Payment Checkout Modal             */}
      {/* --------------------------------------------------------- */}
      {isPlanModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            backgroundColor: "rgba(38, 22, 3, 0.6)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px"
          }}
          onClick={() => setIsPlanModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              border: "1.5px solid var(--accent-amber, #C89547)",
              borderRadius: "18px",
              padding: "32px",
              width: "100%",
              maxWidth: "480px",
              boxShadow: "0 24px 60px rgba(70, 45, 15, 0.25)",
              color: "var(--text-primary, #2B1D11)",
              position: "relative"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
              <div>
                <span style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  PlanForge • Tenant Registration
                </span>
                <h3 style={{ fontSize: "20px", fontWeight: 850, color: "#2B1D11", margin: "4px 0 0 0" }}>
                  {isExistingCompany ? `Upgrade Subscription – ${getPlanDisplayName(selectedPlan.name)}` : `Register Company – ${getPlanDisplayName(selectedPlan.name)}`}
                </h3>
              </div>
              <button
                onClick={() => setIsPlanModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#9C8C7E",
                  fontSize: "20px",
                  cursor: "pointer",
                  padding: "4px 8px"
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: "13px", color: "#6B5B4E", lineHeight: 1.5, marginBottom: "16px" }}>
              {isExistingCompany 
                ? "Upgrade your organization's subscription to instantly activate entitled manufacturing modules." 
                : "Register your company on PlanForge with your chosen subscription plan."}
            </p>

            {planModalError && (
              <div
                style={{
                  padding: "10px 14px",
                  backgroundColor: "rgba(239, 68, 68, 0.12)",
                  border: "1.5px solid #EF4444",
                  borderRadius: "8px",
                  color: "#DC2626",
                  fontSize: "13px",
                  fontWeight: 600,
                  marginBottom: "16px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{planModalError}</span>
              </div>
            )}

            {isExistingCompany ? (
              <form onSubmit={handlePlanSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{
                  padding: "16px",
                  backgroundColor: "var(--bg-main, #F6F3EE)",
                  borderRadius: "12px",
                  border: "1px solid var(--border-subtle, #E8DDCF)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" , flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#8C7B6E", textTransform: "uppercase" }}>Organization</span>
                      <div style={{ fontSize: "15px", fontWeight: 800, color: "#2B1D11" }}>{currentCompanyName}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "#8C7B6E", textTransform: "uppercase" }}>Current Plan</span>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "#B27E33" }}>{getPlanDisplayName(currentPlanName)}</div>
                    </div>
                  </div>

                  <div style={{
                    padding: "12px",
                    backgroundColor: "#FFFFFF",
                    borderRadius: "8px",
                    border: "1.5px solid var(--accent-amber, #C89547)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }}>
                    <div>
                      <span style={{ fontSize: "10px", fontWeight: 800, color: "#059669", textTransform: "uppercase" }}>Target Plan</span>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11" }}>{getPlanDisplayName(selectedPlan.name)}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "15px", fontWeight: 800, color: "#B27E33" }}>{selectedPlan.price}</span>
                      <span style={{ fontSize: "12px", color: "#6B5B4E" }}> {selectedPlan.period}</span>
                    </div>
                  </div>

                  <div style={{ backgroundColor: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: "8px", padding: "12px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 800, color: "#166534", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <CheckCircle2 size={14} color="#16A34A" /> Entitled Manufacturing Modules:
                    </div>
                    <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "11.5px", color: "#15803D", lineHeight: 1.6 }}>
                      {(selectedPlan.id === "pilot" || (selectedPlan.name || "").toLowerCase().includes("pilot")) ? (
                        <li>Produce Module (HMI Touchscreen Console, Shift Execution, Operator & Supervisor)</li>
                      ) : (selectedPlan.id === "starter" || (selectedPlan.name || "").toLowerCase().includes("individual")) ? (
                        <>
                          <li>Produce Module (Operator, Line Lead, Shift Supervisor)</li>
                          <li>Verify Module (Quality Gates, Inline QA Inspection, CCP Validation)</li>
                        </>
                      ) : (selectedPlan.id === "standard" || (selectedPlan.name || "").toLowerCase().includes("bundle")) ? (
                        <>
                          <li>Plan Module (APS Capacity Scheduling, Batch Sequencing)</li>
                          <li>Produce Module (Shopfloor Execution & SCADA Telemetry)</li>
                          <li>Verify Module (Inline Quality & CCP Validation Gates)</li>
                          <li>Maintain Module (CMMS, Breakdown Tracking, PM Schedules, Spares)</li>
                          <li>Move Module (Warehouse Inbound/Outbound, Inventory FIFO)</li>
                        </>
                      ) : (
                        <>
                          <li>All 8 Core Manufacturing Modules (Plan, Produce, Verify, Maintain, Move, People, Improve, Intelligence)</li>
                          <li>Full Cloud Suite with Multi-Plant Corporate SLA</li>
                        </>
                      )}
                    </ul>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    type="button"
                    onClick={() => setIsPlanModalOpen(false)}
                    disabled={isSubmittingPlan}
                    style={{
                      flex: 1,
                      padding: "12px",
                      borderRadius: "8px",
                      border: "1px solid #E8DDCF",
                      backgroundColor: "#FFFFFF",
                      color: "#6B5B4E",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingPlan}
                    className="landing-btn-login"
                    style={{
                      flex: 2,
                      padding: "12px",
                      fontSize: "13px",
                      borderRadius: "8px",
                      justifyContent: "center",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px"
                    }}
                  >
                    {isSubmittingPlan ? "Activating Plan..." : `Confirm Upgrade to ${getPlanDisplayName(selectedPlan.name)} →`}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handlePlanSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "75vh", overflowY: "auto", paddingRight: "4px" }}>
              {/* Section 1: Company Details */}
              <div style={{
                padding: "14px",
                backgroundColor: "var(--bg-main, #F6F3EE)",
                borderRadius: "12px",
                border: "1px solid var(--border-subtle, #E8DDCF)",
              }}>
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#B27E33",
                  marginBottom: "8px",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}>
                  <Building2 size={14} color="#B27E33" /> Company Details
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Manufacturing Ltd"
                    value={planForm.company}
                    onChange={(e) => setPlanForm({ ...planForm, company: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      backgroundColor: "#FFFFFF",
                      border: "1px solid var(--border-subtle, #E8DDCF)",
                      color: "#2B1D11",
                      fontSize: "13px",
                      boxSizing: "border-box",
                      outline: "none"
                    }}
                  />
                </div>
              </div>

              {/* Section 2: Company Owner Details */}
              <div style={{
                padding: "14px",
                backgroundColor: "var(--bg-main, #F6F3EE)",
                borderRadius: "12px",
                border: "1px solid var(--border-subtle, #E8DDCF)",
              }}>
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "var(--accent-cyan, #0284C7)",
                  marginBottom: "10px",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}>
                  <User size={14} color="var(--accent-cyan, #0284C7)" /> Company Owner Details
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {/* Row 1: Name */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                      Company Owner Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Owner full name"
                      value={planForm.name}
                      onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        backgroundColor: "#FFFFFF",
                        border: "1px solid var(--border-subtle, #E8DDCF)",
                        color: "#2B1D11",
                        fontSize: "13px",
                        boxSizing: "border-box",
                        outline: "none"
                      }}
                    />
                  </div>

                  {/* Row 2: Email + Phone */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "10px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                        <Mail size={12} style={{ display: "inline", marginRight: "4px" }} />
                        Owner Email *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@company.com"
                        value={planForm.email}
                        onChange={(e) => setPlanForm({ ...planForm, email: e.target.value })}
                        style={{
                          width: "100%",
                          padding: "10px 14px",
                          borderRadius: "8px",
                          backgroundColor: "#FFFFFF",
                          border: "1px solid var(--border-subtle, #E8DDCF)",
                          color: "#2B1D11",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none"
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                        <Phone size={12} style={{ display: "inline", marginRight: "4px" }} />
                        Owner Phone
                      </label>
                      <input
                        type="tel"
                        placeholder="+1 000 000 0000"
                        value={planForm.phone}
                        onChange={(e) => setPlanForm({ ...planForm, phone: e.target.value })}
                        style={{
                          width: "100%",
                          padding: "10px 14px",
                          borderRadius: "8px",
                          backgroundColor: "#FFFFFF",
                          border: "1px solid var(--border-subtle, #E8DDCF)",
                          color: "#2B1D11",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none"
                        }}
                      />
                    </div>
                  </div>

                  {/* Row 3: Password */}
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                      <Lock size={12} style={{ display: "inline", marginRight: "4px" }} />
                      Owner Password *
                    </label>
                    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                      <input
                        type={showPlanPassword ? "text" : "password"}
                        required
                        placeholder="Create login password (min 6 chars)"
                        value={planForm.password}
                        onChange={(e) => setPlanForm({ ...planForm, password: e.target.value })}
                        autoComplete="new-password"
                        style={{
                          width: "100%",
                          padding: "10px 40px 10px 14px",
                          borderRadius: "8px",
                          backgroundColor: "#FFFFFF",
                          border: "1px solid var(--border-subtle, #E8DDCF)",
                          color: "#2B1D11",
                          fontSize: "13px",
                          boxSizing: "border-box",
                          outline: "none"
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPlanPassword((prev) => !prev)}
                        style={{
                          position: "absolute",
                          right: "10px",
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          color: "#6B5B4E",
                          display: "flex",
                          alignItems: "center",
                          padding: "4px",
                        }}
                        title={showPlanPassword ? "Hide password" : "Show password"}
                      >
                        {showPlanPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Billing & Subscription */}
              <div style={{
                padding: "14px",
                backgroundColor: "var(--bg-main, #F6F3EE)",
                borderRadius: "12px",
                border: "1px solid var(--border-subtle, #E8DDCF)",
              }}>
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "var(--accent-emerald, #16A34A)",
                  marginBottom: "8px",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}>
                  <CreditCard size={14} color="var(--accent-emerald, #16A34A)" /> Billing &amp; Subscription
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#2B1D11", marginBottom: "4px" }}>
                    Selected Plan (Pre-selected)
                  </label>
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#FFFFFF",
                    border: "1.5px solid var(--accent-amber, #C89547)",
                  }}>
                    <span style={{ fontSize: "14px", fontWeight: 800, color: "#2B1D11" }}>
                      {getPlanDisplayName(selectedPlan.name)}
                    </span>
                    <span style={{ fontSize: "13px", fontWeight: 700, color: "#B27E33" }}>
                      {selectedPlan.price} {selectedPlan.period}
                    </span>
                  </div>
                  <p style={{ fontSize: "11px", color: "var(--text-muted, #9C8C7E)", marginTop: "6px", marginBottom: 0 }}>
                    The company owner will use their email and this password to log in.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  disabled={isSubmittingPlan}
                  style={{
                    flex: 1,
                    padding: "11px",
                    borderRadius: "8px",
                    border: "1px solid #E8DDCF",
                    backgroundColor: "#FFFFFF",
                    color: "#6B5B4E",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingPlan}
                  className="landing-btn-login"
                  style={{
                    flex: 2,
                    padding: "11px",
                    fontSize: "13px",
                    borderRadius: "8px",
                    justifyContent: "center",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  {isSubmittingPlan 
                    ? "Creating Company..." 
                    : (selectedPlan.isFree ? "Create Company & Start Pilot →" : "Create Company & Activate Plan →")}
                </button>
              </div>
            </form>
          )}
          </div>
        </div>
      )}

      {/* --------------------------------------------------------- */}
      {/* 10. Legal & Compliance Trust Modal                        */}
      {/* --------------------------------------------------------- */}
      {isLegalModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            backgroundColor: "rgba(38, 22, 3, 0.65)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px"
          }}
          onClick={() => setIsLegalModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: "#FFFFFF",
              border: "1.5px solid var(--accent-amber, #C89547)",
              borderRadius: "18px",
              padding: "0",
              width: "100%",
              maxWidth: "640px",
              maxHeight: "88vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 60px rgba(70, 45, 15, 0.25)",
              color: "var(--text-primary, #2B1D11)",
              position: "relative",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "22px 28px 16px 28px",
                borderBottom: "1px solid var(--border-subtle, #E8DDCF)",
                backgroundColor: "var(--bg-main, #F6F3EE)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <div>
                <span style={{ fontSize: "11px", fontWeight: 800, color: "#B27E33", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  Legal & Regulatory Governance
                </span>
                <h3 style={{ fontSize: "19px", fontWeight: 850, color: "#2B1D11", margin: "2px 0 0 0" }}>
                  PlanForge Trust Center
                </h3>
              </div>
              <button
                onClick={() => setIsLegalModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#9C8C7E",
                  fontSize: "20px",
                  cursor: "pointer",
                  padding: "4px 8px"
                }}
              >
                ✕
              </button>
            </div>

            {/* Navigation Tabs */}
            <div
              style={{
                display: "flex",
                borderBottom: "1px solid #E8DDCF",
                backgroundColor: "#FFFFFF",
                padding: "0 20px"
              }}
            >
              <button
                type="button"
                onClick={() => setLegalModalTab("privacy")}
                style={{
                  padding: "12px 16px",
                  fontSize: "13px",
                  fontWeight: legalModalTab === "privacy" ? 800 : 600,
                  color: legalModalTab === "privacy" ? "#B27E33" : "#6B5B4E",
                  border: "none",
                  borderBottom: legalModalTab === "privacy" ? "2.5px solid #C89547" : "2.5px solid transparent",
                  backgroundColor: "transparent",
                  cursor: "pointer",
                  transition: "all 0.18s ease"
                }}
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab("terms")}
                style={{
                  padding: "12px 16px",
                  fontSize: "13px",
                  fontWeight: legalModalTab === "terms" ? 800 : 600,
                  color: legalModalTab === "terms" ? "#B27E33" : "#6B5B4E",
                  border: "none",
                  borderBottom: legalModalTab === "terms" ? "2.5px solid #C89547" : "2.5px solid transparent",
                  backgroundColor: "transparent",
                  cursor: "pointer",
                  transition: "all 0.18s ease"
                }}
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab("compliance")}
                style={{
                  padding: "12px 16px",
                  fontSize: "13px",
                  fontWeight: legalModalTab === "compliance" ? 800 : 600,
                  color: legalModalTab === "compliance" ? "#B27E33" : "#6B5B4E",
                  border: "none",
                  borderBottom: legalModalTab === "compliance" ? "2.5px solid #C89547" : "2.5px solid transparent",
                  backgroundColor: "transparent",
                  cursor: "pointer",
                  transition: "all 0.18s ease"
                }}
              >
                Compliance Disclosures
              </button>
            </div>

            {/* Modal Body (Scrollable) */}
            <div
              style={{
                padding: "24px 28px",
                overflowY: "auto",
                maxHeight: "56vh",
                fontSize: "13px",
                lineHeight: 1.6,
                color: "#4A3B2C"
              }}
            >
              {legalModalTab === "privacy" && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
                    <h4 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                      Industrial Privacy & Telemetry Policy
                    </h4>
                    <span style={{ fontSize: "11px", color: "#8C7B6E", fontWeight: 600 }}>Effective: January 2026</span>
                  </div>
                  <p style={{ marginBottom: "14px" }}>
                    PlanForge is engineered for mission-critical manufacturing facilities. We recognize that industrial sensory signals, PLC ladder data, and plant yields constitute highly proprietary commercial assets.
                  </p>
                  
                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>1. Zero Data Monetization</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      We do not sell, rent, or commercialize your machine telemetry, recipe setpoints, OEE scores, or packaging volumes to third parties or data brokers under any circumstances.
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>2. Edge Isolation & End-to-End Encryption</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Shopfloor edge gateways transmit telemetry via mutual TLS 1.3 cryptographic channels over outbound-only reverse MQTT/WSS ports. Ingested telemetry is stored using AES-256 at-rest encryption in dedicated tenant partitions.
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>3. Operator Privacy & Shift Logs</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Operator RFID badges and electronic signature timestamps are recorded exclusively for ISO 9001 and FDA 21 CFR Part 11 audit trails, respecting workplace labor laws and employee privacy standards.
                    </p>
                  </div>
                </div>
              )}

              {legalModalTab === "terms" && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
                    <h4 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                      Enterprise Master Subscription Agreement
                    </h4>
                    <span style={{ fontSize: "11px", color: "#8C7B6E", fontWeight: 600 }}>Effective: January 2026</span>
                  </div>
                  <p style={{ marginBottom: "14px" }}>
                    These Terms of Service govern your organization’s access to the PlanForge manufacturing operating system, shopfloor HMIs, and SCADA telemetry ingest engines.
                  </p>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>1. 99.99% Telemetry Uptime SLA</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      PlanForge guarantees 99.99% availability for production-line monitoring. Local edge gateways buffer up to 72 hours of telemetry during unexpected network outages, guaranteeing zero data loss.
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>2. IP Ownership & Sovereign Data Rights</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Customer retains exclusive intellectual property rights to all recipes, production logs, quality inspection gates, and operational metrics. You may export or purge your factory data at any time in open Parquet / JSON formats.
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ fontWeight: 750, color: "#2B1D11", marginBottom: "4px" }}>3. Safety & Physical Override Authority</div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      While PlanForge provides automated CCP quality gates and predictive recommendations, physical emergency e-stops and plant safety interlocks remain under the supervisory governance of on-site plant engineers.
                    </p>
                  </div>
                </div>
              )}

              {legalModalTab === "compliance" && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" , flexWrap: "wrap", gap: "10px" }}>
                    <h4 style={{ fontSize: "16px", fontWeight: 800, color: "#2B1D11", margin: 0 }}>
                      Regulatory Compliance & Industrial Certifications
                    </h4>
                    <span style={{ fontSize: "11px", color: "#8C7B6E", fontWeight: 600 }}>Audited: 2026</span>
                  </div>
                  <p style={{ marginBottom: "14px" }}>
                    PlanForge is architected to satisfy stringent pharmaceutical, food & beverage, and heavy manufacturing regulatory frameworks.
                  </p>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <span style={{ fontSize: "10px", fontWeight: 800, background: "rgba(200, 149, 71, 0.15)", color: "#B27E33", padding: "2px 6px", borderRadius: "4px" }}>FDA VALIDATED</span>
                      <span style={{ fontWeight: 750, color: "#2B1D11" }}>21 CFR Part 11 Electronic Records</span>
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Includes tamper-evident audit logs, non-repudiation cryptographic signatures, dual-authorization sign-offs, and automated shift handover documentation.
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <span style={{ fontSize: "10px", fontWeight: 800, background: "rgba(200, 149, 71, 0.15)", color: "#B27E33", padding: "2px 6px", borderRadius: "4px" }}>ISA-95 LEVEL 3</span>
                      <span style={{ fontWeight: 750, color: "#2B1D11" }}>Manufacturing Operations Management</span>
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Certified data structures for shop-floor work centers, production orders, material lot tracking, and bidirectional ERP integration (SAP S/4HANA, Oracle Cloud).
                    </p>
                  </div>

                  <div style={{ backgroundColor: "#FBF9F5", border: "1px solid #EFEAE2", borderRadius: "10px", padding: "14px", marginBottom: "14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <span style={{ fontSize: "10px", fontWeight: 800, background: "rgba(200, 149, 71, 0.15)", color: "#B27E33", padding: "2px 6px", borderRadius: "4px" }}>SOC 2 TYPE II</span>
                      <span style={{ fontWeight: 750, color: "#2B1D11" }}>Cloud & Edge Security Assurance</span>
                    </div>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "#6B5B4E" }}>
                      Annual third-party audit verifying continuous controls across system availability, data confidentiality, edge intrusion prevention, and vulnerability mitigation.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "14px 28px",
                borderTop: "1px solid var(--border-subtle, #E8DDCF)",
                backgroundColor: "var(--bg-main, #F6F3EE)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <span style={{ fontSize: "11px", color: "#8C7B6E" }}>
                PlanForge Compliance & Legal Operations
              </span>
              <button
                type="button"
                onClick={() => setIsLegalModalOpen(false)}
                className="landing-btn-login"
                style={{
                  padding: "7px 20px",
                  fontSize: "12.5px"
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

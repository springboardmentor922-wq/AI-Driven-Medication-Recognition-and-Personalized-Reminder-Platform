"use client";
import React from "react";
import Link from "next/link";
import { Phone, Shield, ExternalLink, Heart } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-[#071d36] text-slate-300 border-t-4 border-[#0b386b] mt-16 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          {/* Column 1: About Platform */}
          <div>
            <div className="text-white font-bold text-lg mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-amber-400 inline-block rounded-sm"></span>
              PillSync Portal
            </div>
            <p className="text-slate-300 text-sm leading-relaxed mb-3">
              An official medication management platform developed to facilitate prescription digitization,
              timely dose alerts, adherence tracking, and automated refill estimation.
            </p>
            <div className="text-xs text-slate-400">
              National Health Authority • Ministry of Health & Family Welfare
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <div className="text-white font-bold text-base mb-3 uppercase tracking-wider">
              Quick Portals
            </div>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/login?role=patient" className="hover:text-amber-300 transition-colors">
                  Citizen Patient Portal
                </Link>
              </li>
              <li>
                <Link href="/login?role=caregiver" className="hover:text-amber-300 transition-colors">
                  Caregiver Oversight Portal
                </Link>
              </li>
              <li>
                <Link href="/login?role=admin" className="hover:text-amber-300 transition-colors">
                  Platform Admin Console
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-amber-300 transition-colors">
                  New Citizen Registration
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Emergency & Helplines */}
          <div>
            <div className="text-white font-bold text-base mb-3 uppercase tracking-wider">
              Emergency & Support
            </div>
            <div className="bg-[#0c294a] p-4 border border-slate-700 rounded-lg space-y-2">
              <div className="text-amber-400 font-bold text-base flex items-center gap-2">
                <Phone className="w-4 h-4" />
                Emergency: 112
              </div>
              <div className="text-slate-200 text-sm font-medium">
                National Health Helpline: 1075 (Toll-Free)
              </div>
              <div className="text-slate-400 text-xs">
                Available 24x7 across all States and Union Territories
              </div>
            </div>
          </div>
        </div>

        {/* Short, polite healthcare disclaimer and copyright */}
        <div className="border-t border-slate-700/80 pt-4 text-xs text-slate-400 leading-relaxed flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            Notice: PillSync is an organizational reminder utility and does not provide medical diagnosis or alter physician prescriptions.
          </div>
          <div className="text-slate-500 whitespace-nowrap">
            © 2026 Government of India • Ministry of Health
          </div>
        </div>
      </div>
    </footer>
  );
}

// Named alias export for compatibility
export { Footer as GovFooter, Footer };

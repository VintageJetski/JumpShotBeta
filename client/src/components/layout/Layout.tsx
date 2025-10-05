import React, { useEffect } from "react";
import Sidebar from "./Sidebar";
import MobileNav from "./MobileNav";
import { BarChartBig, BarChart } from "lucide-react";
import { useLocation } from "wouter";
import logoImage from "@assets/freepik__background__55629_1759681985167.png";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  
  // Reset scroll position when changing pages
  useEffect(() => {
    const contentArea = document.getElementById('content-area');
    if (contentArea) {
      contentArea.scrollTop = 0;
    }
  }, [location]);

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <header className="glassmorphism py-4 px-6 border-b border-white/5 shadow-lg sticky top-0 z-50">
        <div className="flex justify-center items-center">
          <div className="flex items-center">
            <img src={logoImage} alt="Logo" className="h-10 w-auto" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar */}
        <Sidebar />

        {/* Content Area */}
        <div id="content-area" className="flex-grow overflow-y-auto p-4 md:p-6">
          <div className="page-transition">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Navigation */}
      <MobileNav />
    </div>
  );
}

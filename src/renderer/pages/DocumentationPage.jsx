import React, { useState, useMemo } from 'react';
import { BookOpen, ExternalLink, Lock, Search, Layers, Terminal, HelpCircle } from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';

const DOC_SECTIONS = [
  {
    id: 'sources',
    title: 'Official Upstream Verification Sources',
    icon: ExternalLink,
    badge: 'Verified 2026-12-15',
    content: [
      {
        heading: 'Primary Compatibility References',
        body: 'All compatibility rules in this application are sourced strictly from community-audited upstream repositories and documentation — never invented or scraped from untrusted ad-supported blogs.',
        links: [
          { label: 'ios.cfw.guide — Official Community Jailbreak Guide', url: 'https://ios.cfw.guide/faq/' },
          { label: 'AppleDB — Device & Firmware Matrix', url: 'https://appledb.dev/' },
          { label: 'The Apple Wiki — Hardware & Identifier Archive', url: 'https://theapplewiki.com/wiki/Models' },
          { label: 'opa334/Dopamine — Official Releases', url: 'https://github.com/opa334/Dopamine/releases' },
          { label: 'palera1n/palera1n — Official Releases', url: 'https://github.com/palera1n/palera1n/releases' },
          { label: 'palera1n/palen1x — Bootable Windows Companion', url: 'https://github.com/palera1n/palen1x/releases' },
          { label: 'staturnzz/amethyst — Official Releases', url: 'https://github.com/staturnzz/amethyst/releases' },
          { label: 'opa334/TrollStore — Official Releases', url: 'https://github.com/opa334/TrollStore/releases' },
          { label: 'claration/impactor (PlumeImpactor)', url: 'https://github.com/claration/impactor/releases' },
        ],
      },
    ],
  },
  {
    id: 'security',
    title: 'Security Restrictions & Ethics Policy',
    icon: Lock,
    badge: 'Hard-Enforced',
    content: [
      {
        heading: 'Prohibited Functionality',
        body: 'iOS Jailbreak Assistant is built strictly for legitimate iOS security research, diagnostics, backup verification, and authorized jailbreak preparation on devices you own or have written permission to service. The codebase explicitly excludes passcode bypasses, iCloud Activation Lock circumvention, MDM removal, private data extraction, custom exploits, and execution of third-party binaries.',
      },
      {
        heading: 'Privacy & Identifier Redaction',
        body: 'Sensitive hardware identifiers (UDID, Serial Number, ECID) are masked by default across the UI and scrubbed automatically in structured application logs and exported diagnostic reports. The local backup inspector reads strictly Info.plist, Manifest.plist, and Status.plist metadata — never SMS, photos, contacts, or Keychain files.',
      },
      {
        heading: 'Electron Desktop Hardening',
        body: 'The renderer runs with nodeIntegration: false, contextIsolation: true, sandbox: true, and a strict Content Security Policy. External URLs are validated against an HTTPS allowlist of official upstream domains, and direct downloads are restricted to official GitHub release hosts with SHA-256 verification.',
      },
    ],
  },
  {
    id: 'windows',
    title: 'Windows 10 / 11 Prerequisites',
    icon: Terminal,
    badge: 'Host Setup',
    content: [
      {
        heading: 'Apple Mobile Device Service (USB Drivers)',
        body: 'Install Apple Devices (Microsoft Store) or standalone iTunes for Windows. This installs the Apple USB composite driver and starts Apple Mobile Device Service on TCP 127.0.0.1:27015, which this app queries directly via its pure-Node usbmuxd client.',
      },
      {
        heading: 'Optional: libimobiledevice & libirecovery',
        body: 'To inspect lockdownd metadata (model name, ProductType, iOS version, build number, and battery percentage) directly over USB, place Windows builds of idevice_id.exe, ideviceinfo.exe, and irecovery.exe on your PATH or select their directory under Settings. Even without them, Windows PnP detects Normal, Recovery (PID 1281), and DFU (PID 1227) USB states.',
        links: [
          { label: 'libimobiledevice Official Project', url: 'https://libimobiledevice.org/' },
          { label: 'Apple Support — Update or Restore Your iPhone', url: 'https://support.apple.com/en-us/118106' },
        ],
      },
    ],
  },
  {
    id: 'glossary',
    title: 'Researcher Glossary',
    icon: HelpCircle,
    badge: 'Reference',
    content: [
      {
        heading: 'Semi-Untethered vs. Semi-Tethered',
        body: 'Semi-untethered (e.g., Dopamine, Amethyst, Taurine): device boots into stock iOS without a PC after a reboot; you reopen an app on the device to re-apply the jailbreak. Semi-tethered (e.g., palera1n): device still boots into stock iOS without a PC, but re-entering the jailbroken state requires connecting to a computer (or palen1x USB) in DFU mode.',
      },
      {
        heading: 'Rootless vs. Rootful (FakeFS)',
        body: 'Modern iOS (15+) enforces a Sealed System Volume (SSV). Rootless jailbreaks (Dopamine, modern palera1n) leave / intact and store jailbreak binaries under /var/jb. Rootful/FakeFS creates a writable duplicate of root taking ~5+ GB; fewer modern tweaks target rootful.',
      },
      {
        heading: 'checkm8 (BootROM)',
        body: 'An unpatchable hardware BootROM exploit affecting Apple A7–A11 SoCs (iPhone 5s through iPhone X). Not present on A12+ (arm64e) devices.',
      },
      {
        heading: 'SPTM / PPL / PAC',
        body: 'Hardware/kernel mitigations on newer Apple Silicon (Pointer Authentication on A12+, Page Protection Layer on A12–A16, Secure Page Table Monitor on A17 Pro / M-series and later) that raise the difficulty of kernel/jailbreak research significantly.',
      },
    ],
  },
  {
    id: 'architecture',
    title: 'Application Architecture',
    icon: Layers,
    badge: 'Modular',
    content: [
      {
        heading: 'Process Separation',
        body: 'Electron Main Process hosts SQLite persistence (sql.js WASM with atomic disk writes), structured JSON logging, OS USB PnP probes, pure-Node usbmuxd client, libimobiledevice CLI wrappers, compatibility engine, tool hash verifier, and backup plist parser. A narrow contextBridge preload exposes typed async IPC methods to the React + Vite + Tailwind UI.',
      },
    ],
  },
];

export function DocumentationPage({ onOpenExternal }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.map((sec) => ({
      ...sec,
      content: sec.content.filter(
        (c) =>
          sec.title.toLowerCase().includes(q) ||
          c.heading.toLowerCase().includes(q) ||
          c.body.toLowerCase().includes(q)
      ),
    })).filter((sec) => sec.content.length > 0);
  }, [search]);

  return (
    <div className="space-y-6">
      <Card
        title="Documentation & Upstream Reference Library"
        subtitle="Searchable engineering notes, security policy, glossary, and verified upstream links"
        icon={BookOpen}
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search docs…"
              className="panel-input w-56 py-1.5 pl-8 text-xs"
            />
          </div>
        }
      >
        <p className="text-xs leading-relaxed text-slate-400">
          Every external link is validated against a strict HTTPS allowlist before opening in your default Windows browser.
        </p>
      </Card>

      {filtered.map((section) => {
        const Icon = section.icon;
        return (
          <Card
            key={section.id}
            title={section.title}
            icon={Icon}
            actions={<StatusBadge tone="muted">{section.badge}</StatusBadge>}
          >
            <div className="space-y-5">
              {section.content.map((item, idx) => (
                <div key={idx}>
                  <h3 className="text-sm font-semibold text-slate-100">{item.heading}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{item.body}</p>
                  {item.links && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {item.links.map((lnk) => (
                        <button
                          key={lnk.url}
                          type="button"
                          onClick={() => onOpenExternal(lnk.url)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-borderSubtle bg-inset px-3 py-2 text-left text-xs text-sky-300 transition hover:border-sky-500/40 hover:bg-cardHover"
                        >
                          <span className="truncate">{lnk.label}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

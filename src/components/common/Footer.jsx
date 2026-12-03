// ============================================
// FOOTER
// ============================================
import React from 'react';
import { Link } from 'react-router-dom';
import { BUSINESS } from '../../utils/businessInfo';
import { FiInstagram, FiFacebook, FiTwitter, FiMail, FiPhone, FiMapPin } from 'react-icons/fi';
import EptomartLogo from './EptomartLogo';

export default function Footer() {
  return (
    <footer className="text-gray-400 mt-auto" style={{background:'var(--nav-bg,#0B1729)'}}>
      {/* Brand accent line */}
      <div className="h-0.5" style={{ background: 'linear-gradient(90deg, transparent, var(--brand,#f4941c) 30%, #6db651 70%, transparent)' }} />
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">

          {/* Brand */}
          <div>
            <div className="mb-4">
              <EptomartLogo variant="horizontal" height={38} />
            </div>
            <p className="text-sm leading-relaxed mb-4">
              India's fast & affordable online shopping destination. Quality products delivered to your door.
            </p>
            <div className="flex gap-3">
              {[FiInstagram, FiFacebook, FiTwitter].map((Icon, i) => (
                <a key={i} href="#" className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors" style={{background:'#0E2040'}} onMouseEnter={e=>e.currentTarget.style.background='var(--brand,#f4941c)'} onMouseLeave={e=>e.currentTarget.style.background='#0E2040'}>
                  <Icon size={16} />
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-semibold mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              {[['Home', '/'], ['Shop', '/shop'], ['My Orders', '/orders'], ['My Profile', '/profile']].map(([label, path]) => (
                <li key={path}>
                  <Link to={path} className="transition-colors hover:text-orange-400">{label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Help */}
          <div>
            <h4 className="text-white font-semibold mb-4">Help & Support</h4>
            <ul className="space-y-2 text-sm">
              {[
                { label: 'Contact Us', href: '/contact' },
                { label: 'FAQ',              href: '/faq' },
                { label: 'Shipping Policy',  href: '/shipping-policy' },
                { label: 'Return Policy',    href: '/return-policy' },
                { label: 'Privacy Policy',   href: '/privacy-policy' },
                { label: 'Terms of Service', href: '/terms-of-service' },
              ].map(item => (
                <li key={item.label}>
                  <Link to={item.href} className="transition-colors hover:text-orange-400">{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-white font-semibold mb-4">Contact Us</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center gap-2">
                <FiMail size={15} className="flex-shrink-0" style={{color:'var(--brand,#f4941c)'}} />
                <span>{BUSINESS.email}</span>
              </li>
              <li className="flex items-center gap-2">
                <FiPhone size={15} className="flex-shrink-0" style={{color:'var(--brand,#f4941c)'}} />
                <span>{BUSINESS.phone}</span>
              </li>
              <li className="flex items-start gap-2">
                <FiMapPin size={15} className="text-primary-400 flex-shrink-0 mt-0.5" />
                <span className="text-xs leading-relaxed">{BUSINESS.address}</span>
              </li>
            </ul>

            {/* Payment badges */}
            <div className="mt-4">
              <p className="text-xs mb-2 text-gray-500">Accepted Payments</p>
              <div className="flex gap-2 flex-wrap">
                {['UPI', 'COD', 'Cards', 'NetBanking'].map(method => (
                  <span key={method} className="px-2 py-1 bg-gray-800 rounded text-xs text-gray-300">{method}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SEO — crawlable internal links to the city / locality landing pages */}
        <div className="border-t border-gray-800 pt-6 mb-2">
          <h4 className="text-white font-semibold mb-3 text-sm">Fresh vegetables &amp; fruits — Chennai &amp; Tamil Nadu</h4>
          <p className="text-xs leading-relaxed text-gray-500">
            {[
              ["Today's Koyambedu rates", '/koyambedu-rates'], ['Vegetables online Chennai', '/vegetables-online-chennai'], ['Wholesale vegetables Chennai', '/wholesale-vegetables-chennai'],
              ['Same-day delivery Chennai', '/same-day-delivery-chennai'], ['Fruit baskets Chennai', '/fruit-basket-chennai'],
              ['Koyambedu market online', '/koyambedu-market-online'], ['Tamil Nadu', '/tamil-nadu-vegetables-fruits-online'],
              ['Anna Nagar', '/areas/anna-nagar'], ['T Nagar', '/areas/t-nagar'], ['Adyar', '/areas/adyar'], ['Velachery', '/areas/velachery'],
              ['Tambaram', '/areas/tambaram'], ['Porur', '/areas/porur'], ['Valasaravakkam', '/areas/valasaravakkam'], ['Ambattur', '/areas/ambattur'],
              ['Coimbatore', '/cities/coimbatore'], ['Madurai', '/cities/madurai'], ['Trichy', '/cities/tiruchirappalli'], ['Salem', '/cities/salem'],
            ].map(([label, href], i) => (
              <span key={href}>{i > 0 && ' · '}<a href={href} className="hover:text-orange-400">{label}</a></span>
            ))}
          </p>
        </div>

        {/* SEO — visible, sitewide contextual copy for retail/wholesale
            fruits & vegetables, fruit baskets, and same-day delivery
            searches across Chennai, Tamil Nadu and India. */}
        <p className="text-xs text-gray-500 border-t border-gray-800 pt-6 leading-relaxed">
          Eptomart is an online retail and wholesale marketplace for fresh fruits and vegetables, fruit baskets & gift hampers, groceries and more —
          with same-day delivery available across Chennai, Tamil Nadu and India.
        </p>

        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs">© {new Date().getFullYear()} Eptomart. All rights reserved. Made with ❤️ in India 🇮🇳</p>
          <p className="text-xs">GST Registered Business</p>
        </div>
      </div>
    </footer>
  );
}

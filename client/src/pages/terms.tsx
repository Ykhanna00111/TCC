import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, ArrowLeft, Mail, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";

export default function Terms() {
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back Button */}
        <div className="mb-8">
          <Button variant="ghost" className="text-gray-400 hover:text-white mb-4" asChild>
            <Link href="/">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to CyberConnect
            </Link>
          </Button>
        </div>

        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <FileText className="w-12 h-12 text-green-400 mr-3" />
            <h1 className="text-4xl font-bold text-white">Terms of Service</h1>
          </div>
          <p className="text-gray-400">
            <span className="text-white">The</span><span className="text-green-400">CyberConnect</span> - 
            A <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300">Meta Infinium</a> Product
          </p>
          <p className="text-sm text-gray-500 mt-2">Last Updated: November 24, 2026</p>
        </div>

        <Card className="bg-gray-800 border-gray-700 mb-8">
          <CardContent className="pt-6 space-y-8">
            {/* Introduction */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Agreement to Terms</h2>
              <p className="text-gray-300 leading-relaxed">
                These Terms of Service ("Terms") constitute a legally binding agreement between you and Meta Infinium ("Company", "we", "us", or "our") 
                concerning your access to and use of TheCyberConnect platform. By accessing or using the platform, you agree to be bound by these Terms. 
                If you do not agree to these Terms, you may not access or use the platform.
              </p>
            </section>

            {/* Platform Description */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Platform Description</h2>
              <p className="text-gray-300 leading-relaxed">
                TheCyberConnect is a Unified Cybersecurity Platform operated by Meta Infinium that provides access to job opportunities, 
                educational courses, content resources, and industry events. The platform connects cybersecurity professionals, 
                educators, employers, and learners in a unified ecosystem.
              </p>
            </section>

            {/* User Accounts */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">User Accounts</h2>
              <div className="space-y-3">
                <p className="text-gray-300 leading-relaxed">
                  To access certain features of the platform, you must create an account. When creating an account, you agree to:
                </p>
                <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                  <li>Provide accurate, current, and complete information</li>
                  <li>Maintain and update your information to keep it accurate</li>
                  <li>Maintain the security of your account credentials</li>
                  <li>Accept responsibility for all activities under your account</li>
                  <li>Notify us immediately of any unauthorized use of your account</li>
                  <li>Not create multiple accounts or share your account with others</li>
                  <li>Not use another user's account without permission</li>
                </ul>
                <p className="text-gray-300 leading-relaxed mt-3">
                  We reserve the right to suspend or terminate accounts that violate these Terms.
                </p>
              </div>
            </section>

            {/* User Roles */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">User Roles and Responsibilities</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Regular Users</h3>
                  <p className="text-gray-300 leading-relaxed">
                    Regular users can browse jobs, enroll in courses, read content, and participate in events. 
                    Users are expected to engage respectfully and professionally with the community.
                  </p>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Content Creators</h3>
                  <p className="text-gray-300 leading-relaxed">
                    Creators can create courses, publish educational content, and organize events.
                    Job opportunities are managed by authorized organization members and are subject
                    to the separate opportunity publication workflow. Creators are responsible for
                    the accuracy, legality, and quality of their submissions. Content remains
                    subject to moderation and these content guidelines.
                  </p>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Opportunity applications</h3>
                  <p className="text-gray-300 leading-relaxed">
                    Candidates choose which professional-profile sections to share when applying.
                    Those sections are provided to the named organization only for the selected
                    recruitment process. Organization membership is not a claim of verification,
                    and publication does not guarantee a hiring outcome.
                  </p>
                </div>
              </div>
            </section>

            {/* Acceptable Use */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Acceptable Use Policy</h2>
              <p className="text-gray-300 leading-relaxed mb-3">
                You agree not to use the platform to:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                <li>Violate any applicable laws or regulations</li>
                <li>Infringe on intellectual property rights of others</li>
                <li>Post false, misleading, or fraudulent information</li>
                <li>Harass, abuse, or harm other users</li>
                <li>Distribute malware, viruses, or malicious code</li>
                <li>Engage in unauthorized hacking or security testing</li>
                <li>Spam or send unsolicited communications</li>
                <li>Scrape or collect data without permission</li>
                <li>Impersonate others or misrepresent your affiliation</li>
                <li>Interfere with platform operations or security</li>
              </ul>
            </section>

            {/* Content Guidelines */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Content Guidelines</h2>
              <div className="space-y-3">
                <p className="text-gray-300 leading-relaxed">
                  All content submitted to the platform must:
                </p>
                <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                  <li>Be relevant to cybersecurity and the platform's purpose</li>
                  <li>Be original or properly attributed with necessary permissions</li>
                  <li>Be accurate and not intentionally misleading</li>
                  <li>Comply with professional and ethical standards</li>
                  <li>Not contain illegal, harmful, or offensive material</li>
                  <li>Not promote illegal activities or unauthorized hacking</li>
                </ul>
                <p className="text-gray-300 leading-relaxed mt-3">
                  We reserve the right to review, moderate, edit, or remove any content that violates these guidelines.
                </p>
              </div>
            </section>

            {/* Intellectual Property */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Intellectual Property Rights</h2>
              <div className="space-y-3">
                <h3 className="text-lg font-semibold text-green-400">Platform Content</h3>
                <p className="text-gray-300 leading-relaxed">
                  The platform, including its design, features, text, graphics, logos, and software, is owned by Meta Infinium 
                  and protected by intellectual property laws. You may not copy, modify, distribute, or create derivative works 
                  without our express written permission.
                </p>
                
                <h3 className="text-lg font-semibold text-green-400 mt-4">User Content</h3>
                <p className="text-gray-300 leading-relaxed">
                  You retain ownership of content you submit to the platform. By submitting content, you grant Meta Infinium 
                  a worldwide, non-exclusive, royalty-free license to use, display, reproduce, and distribute your content 
                  on the platform for the purpose of providing and promoting our services.
                </p>
              </div>
            </section>

            {/* Payment and Fees */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Payment and Fees</h2>
              <p className="text-gray-300 leading-relaxed">
                Some features of the platform, such as premium courses, may require payment. You agree to:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4 mt-3">
                <li>Provide accurate payment information</li>
                <li>Pay all fees and charges incurred</li>
                <li>Understand that fees are non-refundable except as required by law</li>
                <li>Accept that prices may change with notice</li>
              </ul>
            </section>

            {/* Disclaimers */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Disclaimers</h2>
              <p className="text-gray-300 leading-relaxed mb-3">
                THE PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                <li>Warranties of merchantability or fitness for a particular purpose</li>
                <li>Warranties regarding accuracy, reliability, or completeness of content</li>
                <li>Warranties that the platform will be uninterrupted or error-free</li>
                <li>Warranties regarding job placements, course outcomes, or career success</li>
              </ul>
              <p className="text-gray-300 leading-relaxed mt-3">
                We do not endorse, guarantee, or assume responsibility for any content, job postings, courses, 
                or events posted by third-party creators.
              </p>
            </section>

            {/* Limitation of Liability */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Limitation of Liability</h2>
              <p className="text-gray-300 leading-relaxed">
                TO THE MAXIMUM EXTENT PERMITTED BY LAW, META INFINIUM SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, 
                SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT LIMITED TO LOSS OF PROFITS, DATA, OR OTHER INTANGIBLE LOSSES, 
                RESULTING FROM YOUR USE OF OR INABILITY TO USE THE PLATFORM.
              </p>
            </section>

            {/* Indemnification */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Indemnification</h2>
              <p className="text-gray-300 leading-relaxed">
                You agree to indemnify and hold harmless Meta Infinium, its officers, directors, employees, and agents from any claims, 
                damages, losses, liabilities, and expenses (including legal fees) arising from your use of the platform, 
                your violation of these Terms, or your violation of any rights of another party.
              </p>
            </section>

            {/* Termination */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Termination</h2>
              <p className="text-gray-300 leading-relaxed">
                We reserve the right to suspend or terminate your access to the platform at any time, with or without notice, 
                for any reason, including violation of these Terms. You may also terminate your account at any time by contacting us. 
                Upon termination, your right to use the platform will immediately cease.
              </p>
            </section>

            {/* Governing Law */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Governing Law and Dispute Resolution</h2>
              <p className="text-gray-300 leading-relaxed">
                These Terms shall be governed by and construed in accordance with applicable laws. 
                Any disputes arising from these Terms or your use of the platform shall be resolved through binding arbitration 
                or in the courts having jurisdiction, as determined by Meta Infinium.
              </p>
            </section>

            {/* Changes to Terms */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Changes to These Terms</h2>
              <p className="text-gray-300 leading-relaxed">
                We reserve the right to modify these Terms at any time. We will notify users of any material changes by 
                posting the updated Terms on the platform and updating the "Last Updated" date. 
                Your continued use of the platform after such changes constitutes your acceptance of the new Terms.
              </p>
            </section>

            {/* Contact */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Contact Information</h2>
              <p className="text-gray-300 leading-relaxed mb-4">
                If you have any questions about these Terms of Service, please contact Meta Infinium:
              </p>
              <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
                <p className="text-gray-300 mb-2">
                  <span className="font-semibold text-white">Company:</span> Meta Infinium
                </p>
                <p className="text-gray-300 mb-2">
                  <Mail className="w-4 h-4 inline mr-2 text-green-400" />
                  <a href="mailto:metainfinium@gmail.com" className="text-green-400 hover:text-green-300">
                    metainfinium@gmail.com
                  </a>
                </p>
                <p className="text-gray-300">
                  <ExternalLink className="w-4 h-4 inline mr-2 text-green-400" />
                  <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300">
                    www.metainfinium.com
                  </a>
                </p>
              </div>
            </section>

            {/* Acknowledgment */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Acknowledgment</h2>
              <p className="text-gray-300 leading-relaxed">
                BY USING THECYBERCONNECT PLATFORM, YOU ACKNOWLEDGE THAT YOU HAVE READ THESE TERMS OF SERVICE 
                AND AGREE TO BE BOUND BY THEM.
              </p>
            </section>
          </CardContent>
        </Card>

        {/* Footer Attribution */}
        <div className="text-center text-gray-500 text-sm mb-8">
          <p>© {currentYear} Meta Infinium. All rights reserved.</p>
          <p className="mt-1">
            <span className="text-white">The</span><span className="text-green-400">CyberConnect</span> is a product of{" "}
            <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:text-green-300">
              Meta Infinium
            </a>
          </p>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}

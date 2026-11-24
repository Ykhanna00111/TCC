import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Shield, ArrowLeft, Mail, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/footer";
import { Link } from "wouter";

export default function Privacy() {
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
            <Shield className="w-12 h-12 text-green-400 mr-3" />
            <h1 className="text-4xl font-bold text-white">Privacy Policy</h1>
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
              <h2 className="text-2xl font-bold text-white mb-4">Introduction</h2>
              <p className="text-gray-300 leading-relaxed">
                Meta Infinium ("we", "our", or "us") operates TheCyberConnect platform. This Privacy Policy explains how we collect, 
                use, disclose, and safeguard your information when you use our Unified Cybersecurity Platform. 
                Please read this privacy policy carefully. If you do not agree with the terms of this privacy policy, 
                please do not access the platform.
              </p>
            </section>

            {/* Information We Collect */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Information We Collect</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Personal Information</h3>
                  <p className="text-gray-300 leading-relaxed mb-2">
                    We collect personal information that you voluntarily provide to us when you register on the platform, including:
                  </p>
                  <ul className="list-disc list-inside text-gray-300 space-y-1 ml-4">
                    <li>Name (first and last name)</li>
                    <li>Email address</li>
                    <li>Username</li>
                    <li>Password (encrypted)</li>
                    <li>Profile information</li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Usage Data</h3>
                  <p className="text-gray-300 leading-relaxed">
                    We automatically collect certain information when you visit, use, or navigate the platform, including:
                  </p>
                  <ul className="list-disc list-inside text-gray-300 space-y-1 ml-4">
                    <li>Browser and device information</li>
                    <li>IP address</li>
                    <li>Usage patterns and preferences</li>
                    <li>Pages viewed and features accessed</li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Content Information</h3>
                  <p className="text-gray-300 leading-relaxed">
                    Information you provide when creating or interacting with content on the platform:
                  </p>
                  <ul className="list-disc list-inside text-gray-300 space-y-1 ml-4">
                    <li>Job postings and applications</li>
                    <li>Course materials and enrollments</li>
                    <li>Articles, tutorials, and writeups</li>
                    <li>Event registrations and participation</li>
                    <li>Comments and interactions</li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-green-400 mb-2">Opportunity applications</h3>
                  <p className="text-gray-300 leading-relaxed">
                    When you apply, the selected professional-profile sections and your selection
                    are copied into an application and shared only with the receiving organization
                    for that opportunity. Your account email, private evidence references,
                    credential IDs, and unselected sections are not shared by the application.
                    Application data is retained for up to 12 months after submission, or up to
                    30 days after withdrawal, whichever comes first, and is then deleted. We do not
                    use application information for unrelated marketing without separate consent.
                  </p>
                </div>
              </div>
            </section>

            {/* How We Use Your Information */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">How We Use Your Information</h2>
              <p className="text-gray-300 leading-relaxed mb-3">
                We use the information we collect for the following purposes:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                <li>To provide and maintain our platform services</li>
                <li>To create and manage your account</li>
                <li>To process your requests and transactions</li>
                <li>To send you technical notices and support messages</li>
                <li>To communicate with you about platform updates and opportunities</li>
                <li>To improve and personalize your experience</li>
                <li>To monitor and analyze usage patterns</li>
                <li>To detect and prevent fraud or abuse</li>
                <li>To operate the recruitment process for opportunities you apply to</li>
                <li>To comply with legal obligations</li>
              </ul>
            </section>

            {/* Data Sharing */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Information Sharing and Disclosure</h2>
              <p className="text-gray-300 leading-relaxed mb-3">
                We may share your information in the following circumstances:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                <li><span className="font-semibold">With other users:</span> Profile information and content you choose to make public</li>
                <li><span className="font-semibold">With service providers:</span> Third-party vendors who assist in platform operations</li>
                <li><span className="font-semibold">For legal purposes:</span> When required by law or to protect our rights</li>
                <li><span className="font-semibold">Business transfers:</span> In connection with mergers, acquisitions, or asset sales</li>
              </ul>
              <p className="text-gray-300 leading-relaxed mt-3">
                We do not sell your personal information to third parties.
              </p>
            </section>

            {/* Data Security */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Data Security</h2>
              <p className="text-gray-300 leading-relaxed">
                We implement appropriate technical and organizational security measures to protect your personal information. 
                This includes encryption of passwords, secure data transmission, and regular security assessments. 
                However, no method of transmission over the internet or electronic storage is 100% secure, 
                and we cannot guarantee absolute security.
              </p>
            </section>

            {/* Data Retention */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Data Retention</h2>
              <p className="text-gray-300 leading-relaxed">
                We retain your personal information for as long as necessary to fulfill the purposes outlined in this privacy policy, 
                unless a longer retention period is required or permitted by law. When you delete your account, 
                we will delete or anonymize your personal information within a reasonable timeframe.
              </p>
            </section>

            {/* Your Rights */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Your Privacy Rights</h2>
              <p className="text-gray-300 leading-relaxed mb-3">
                You have the following rights regarding your personal information:
              </p>
              <ul className="list-disc list-inside text-gray-300 space-y-2 ml-4">
                <li><span className="font-semibold">Access:</span> Request access to your personal information</li>
                <li><span className="font-semibold">Correction:</span> Request correction of inaccurate information</li>
                <li><span className="font-semibold">Deletion:</span> Request deletion of your personal information</li>
                <li><span className="font-semibold">Data portability:</span> Request a copy of your data in a portable format</li>
                <li><span className="font-semibold">Opt-out:</span> Unsubscribe from marketing communications</li>
              </ul>
              <p className="text-gray-300 leading-relaxed mt-3">
                To exercise these rights, please contact us at{" "}
                <a href="mailto:metainfinium@gmail.com" className="text-green-400 hover:text-green-300">
                  metainfinium@gmail.com
                </a>
              </p>
            </section>

            {/* Cookies */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Cookies and Tracking</h2>
              <p className="text-gray-300 leading-relaxed">
                We use cookies and similar tracking technologies to track activity on our platform and store certain information. 
                Cookies are files with a small amount of data that are sent to your browser from a website and stored on your device. 
                You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.
              </p>
            </section>

            {/* Children's Privacy */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Children's Privacy</h2>
              <p className="text-gray-300 leading-relaxed">
                Our platform is not intended for individuals under the age of 13. We do not knowingly collect personal information 
                from children under 13. If you become aware that a child has provided us with personal information, 
                please contact us, and we will take steps to delete such information.
              </p>
            </section>

            {/* Changes to Policy */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Changes to This Privacy Policy</h2>
              <p className="text-gray-300 leading-relaxed">
                We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new 
                Privacy Policy on this page and updating the "Last Updated" date. You are advised to review this Privacy Policy 
                periodically for any changes. Changes to this Privacy Policy are effective when they are posted on this page.
              </p>
            </section>

            {/* Contact */}
            <section>
              <h2 className="text-2xl font-bold text-white mb-4">Contact Us</h2>
              <p className="text-gray-300 leading-relaxed mb-4">
                If you have any questions about this Privacy Policy, please contact Meta Infinium:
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

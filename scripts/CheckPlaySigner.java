// Run with JDK 17+ and the public SHA-256 fingerprint from Play's upload key certificate.
// No private signing material or network connection is needed.
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Locale;
import java.util.jar.JarFile;

class CheckPlaySigner {
    public static void main(String[] args) throws Exception {
        if (args.length != 2) {
            throw new IllegalArgumentException("Usage: java scripts/CheckPlaySigner.java file.aab UPLOAD_SHA256");
        }
        byte[] expected = HexFormat.of().parseHex(args[1].replace(":", "").trim());
        if (expected.length != 32) throw new IllegalArgumentException("Expected SHA-256");
        var seen = new HashSet<String>();
        int checked = 0;
        try (var jar = new JarFile(args[0], true)) {
            var entries = jar.entries();
            while (entries.hasMoreElements()) {
                var entry = entries.nextElement();
                String name = entry.getName();
                if (!seen.add(name)) throw new SecurityException("Duplicate entry: " + name);
                if (entry.isDirectory() || name.toUpperCase(Locale.ROOT).matches(
                        "META-INF/(MANIFEST\\.MF|[^/]+\\.(SF|RSA|EC|DSA)|SIG-[^/]+)")) continue;
                // Reading to EOF triggers the JDK's JAR digest and signature verification.
                try (var input = jar.getInputStream(entry)) {
                    input.transferTo(OutputStream.nullOutputStream());
                }
                var signers = entry.getCodeSigners();
                if (signers == null || signers.length != 1) {
                    throw new SecurityException("Expected a single signer for " + name);
                }
                var leaf = (X509Certificate) signers[0].getSignerCertPath().getCertificates().get(0);
                leaf.checkValidity();
                if (leaf.getSubjectX500Principal().getName().toLowerCase(Locale.ROOT).contains("cn=android debug")) {
                    throw new SecurityException("Android Debug certificate. Do not upload to Play.");
                }
                var actual = MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded());
                if (!MessageDigest.isEqual(expected, actual)) {
                    throw new SecurityException("Signer differs from the expected Play upload certificate.");
                }
                checked++;
            }
        }
        if (checked == 0 || !seen.contains("base/manifest/AndroidManifest.xml") || !seen.contains("BundleConfig.pb")) {
            throw new SecurityException("Missing Android App Bundle content.");
        }
        System.out.println("Upload certificate and signatures verified for " + checked + " entries.");
    }
}

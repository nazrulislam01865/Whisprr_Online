// The only module that knows about Matrix (ADR-13). Nothing from the library appears in its public functions.
plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.serialization)
}
android {
    namespace = "online.whisprr.connector"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig { minSdk = 28 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
dependencies {
    implementation(libs.matrix)
    implementation(libs.serialization)
    implementation(libs.tink)
    api(libs.coroutines)
    testImplementation(libs.junit)
}

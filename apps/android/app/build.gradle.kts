plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}
android {
    namespace = "online.whisprr.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        applicationId = "online.whisprr.app"
        minSdk = 28
        targetSdk = 37
        versionCode = 1
        versionName = "0.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    buildTypes {
        debug {
            // One file per processor type keeps the test app small.
            ndk { abiFilters += (findProperty("abi") as String? ?: "arm64-v8a").split(",") }
        }
        release { isMinifyEnabled = false }
    }
    buildFeatures { compose = true }
    // Smaller files to download and send, at the cost of more space on the phone.
    packaging { jniLibs.useLegacyPackaging = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // Draws the screens in ordinary tests, without a phone.
    testOptions { unitTests { isIncludeAndroidResources = true } }
    lint {
        warningsAsErrors = false
        abortOnError = true
        disable += "CredManMissingDal" // for passwords shared with a website, which the recovery key is not
    }
}
dependencies {
    implementation(project(":connector"))
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.browser)
    implementation(libs.biometric)
    implementation(libs.lifecycle.runtime)
    implementation(libs.lifecycle.compose)
    implementation(libs.lifecycle.viewmodel)
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.junit)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.test)
    debugImplementation(libs.compose.test.manifest)
    debugImplementation(libs.compose.tooling)
    // Used only by the phone tests until linking gets its own screens in Stage 3.
    debugImplementation(libs.camera.camera2)
    debugImplementation(libs.camera.lifecycle)
    debugImplementation(libs.camera.view)
    debugImplementation(libs.credentials)
    debugImplementation(libs.zxing)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.test.runner)
}

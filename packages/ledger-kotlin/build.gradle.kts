import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    kotlin("jvm") version "2.2.21"
    `java-library`
}

group = "org.evolutionx.split"
version = "0.1.0"

repositories {
    mavenCentral()
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
        allWarningsAsErrors.set(true)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

dependencies {
    testImplementation("org.junit.jupiter:junit-jupiter:5.13.4")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher:1.13.4")
    testImplementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
}

dependencyLocking {
    lockAllConfigurations()
}

val fixtureFile = providers.environmentVariable("LEDGER_FIXTURES_PATH")
    .map { file(it) }
    .orElse(layout.projectDirectory.file("../../fixtures/ledger-v1.json").asFile)

tasks.test {
    useJUnitPlatform()
    inputs.file(fixtureFile).withPathSensitivity(PathSensitivity.RELATIVE)
    systemProperty("ledger.fixtures.path", fixtureFile.get().absolutePath)
    testLogging {
        events("failed", "skipped")
    }
}

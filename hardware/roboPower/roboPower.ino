// roboPower for tvBox: measures how much the device plugged into roboPower
// draws, and tells the box over the USB cable, once a second, as one line:
//
//   {"power":1712}
//
// The box turns the TV on while that number is above the threshold set under
// TV on its website. This build only measures: the thyristor ("AC switch",
// D7) is kept on, so the device always has power, and there is no daily
// allowance and no Adafruit IO. roboPower's original firmware is in the
// roboButton repo (arduino/particle/workbench/roboPower).
//
// Wiring (unchanged, see roboButton's schematics/roboPower.jpg): the SparkFun
// ACS723 current sensor's Vout on A0, the thyristor's signal on D7, the
// warning output on D0.
//
// Flash it from the tvBox repo's folder (see hardware/roboPower/README.md):
//   particle flash <the Photon's name> hardware/roboPower
//
// The number is the swing of the sensor's output, in the Photon's ADC steps
// (0-4095 for 0-3.3 V), across a few mains cycles: bigger the more current
// flows, and never quite 0, because of the sensor's noise (about 100 on the
// first one). It isn't watts; set the threshold from what the website shows
// with the device off and on.

SYSTEM_THREAD(ENABLED); // measure and report even while Wi-Fi or the cloud is down

const int CURRENT_METER_PIN = A0;
const int POWER_PIN = D7;
const int AUX_PIN = D0;

// One reading: the highest minus the lowest sample over WINDOW_MILLIS (six
// cycles of 60 Hz mains), so it doesn't depend on where the sensor's zero is.
const unsigned long WINDOW_MILLIS = 100;
// Each report averages this many readings, spread over the second.
const int WINDOWS_PER_REPORT = 5;
const unsigned long REPORT_EVERY_MILLIS = 1000;

// The last reported number, also a Particle variable (named "power" there;
// the name `power` itself is taken by Device OS).
int measuredPower = 0;
unsigned long lastReport = 0;

void setup() {
    pinMode(POWER_PIN, OUTPUT);
    pinMode(AUX_PIN, OUTPUT);
    digitalWrite(POWER_PIN, HIGH); // the device always has power
    digitalWrite(AUX_PIN, LOW);

    Particle.variable("power", measuredPower); // to check it from the Particle console

    Serial.begin(9600); // USB serial: /dev/ttyACM0 on the box
}

int swing() {
    int lowest = 4095;
    int highest = 0;
    unsigned long start = millis();
    while (millis() - start < WINDOW_MILLIS) {
        int sample = analogRead(CURRENT_METER_PIN);
        if (sample < lowest) lowest = sample;
        if (sample > highest) highest = sample;
        delayMicroseconds(200);
    }
    return highest - lowest;
}

void loop() {
    long sum = 0;
    for (int i = 0; i < WINDOWS_PER_REPORT; i++) {
        sum += swing();
        delay(80); // spread the windows over the second
    }
    measuredPower = sum / WINDOWS_PER_REPORT;

    // Keep the device powered, whatever happened (a restart, a cloud call).
    digitalWrite(POWER_PIN, HIGH);

    unsigned long now = millis();
    if (now - lastReport < REPORT_EVERY_MILLIS) delay(REPORT_EVERY_MILLIS - (now - lastReport));
    lastReport = millis();
    Serial.printlnf("{\"power\":%d}", measuredPower);
}

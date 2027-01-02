package com.questphonestream.agent

import android.content.Context

/**
 * Persists the agent configuration across app restarts.
 *
 * Values live in app-private SharedPreferences (MODE_PRIVATE), matching the
 * Quest client's PlayerPrefs behaviour. The signaling token is a LAN pairing
 * secret; if this ever leaves the local network, move it to
 * EncryptedSharedPreferences.
 */
class ConfigStore(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var signalingUrl: String
        get() = prefs.getString(KEY_SIGNALING_URL, DEFAULT_SIGNALING_URL) ?: DEFAULT_SIGNALING_URL
        set(value) = prefs.edit().putString(KEY_SIGNALING_URL, value.trim()).apply()

    var token: String
        get() = prefs.getString(KEY_TOKEN, "") ?: ""
        set(value) = prefs.edit().putString(KEY_TOKEN, value.trim()).apply()

    var deviceId: String
        get() = prefs.getString(KEY_DEVICE_ID, DEFAULT_DEVICE_ID) ?: DEFAULT_DEVICE_ID
        set(value) = prefs.edit().putString(KEY_DEVICE_ID, value.trim()).apply()

    var questDeviceId: String
        get() = prefs.getString(KEY_QUEST_DEVICE_ID, DEFAULT_QUEST_DEVICE_ID) ?: DEFAULT_QUEST_DEVICE_ID
        set(value) = prefs.edit().putString(KEY_QUEST_DEVICE_ID, value.trim()).apply()

    var sessionId: String
        get() = prefs.getString(KEY_SESSION_ID, DEFAULT_SESSION_ID) ?: DEFAULT_SESSION_ID
        set(value) = prefs.edit().putString(KEY_SESSION_ID, value.trim()).apply()

    fun save(
        signalingUrl: String,
        token: String,
        deviceId: String,
        questDeviceId: String,
        sessionId: String
    ) {
        prefs.edit()
            .putString(KEY_SIGNALING_URL, signalingUrl.trim())
            .putString(KEY_TOKEN, token.trim())
            .putString(KEY_DEVICE_ID, deviceId.trim())
            .putString(KEY_QUEST_DEVICE_ID, questDeviceId.trim())
            .putString(KEY_SESSION_ID, sessionId.trim())
            .apply()
    }

    companion object {
        private const val PREFS_NAME = "quest_phone_stream_config"
        private const val KEY_SIGNALING_URL = "signaling_url"
        private const val KEY_TOKEN = "token"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_QUEST_DEVICE_ID = "quest_device_id"
        private const val KEY_SESSION_ID = "session_id"

        const val DEFAULT_SIGNALING_URL = "ws://<host-lan-ip>:8787"
        const val DEFAULT_DEVICE_ID = "android-phone-001"
        const val DEFAULT_QUEST_DEVICE_ID = "quest-3s-001"
        const val DEFAULT_SESSION_ID = "local-session-001"
    }
}

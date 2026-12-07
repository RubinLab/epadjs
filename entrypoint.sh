#!/bin/bash
# generate a object in the format npm build does with the environment variables
get_react_environment_vars() {
    ALL_ENV=$(env | sed -e 's/=.*//g')
    NEW_OBJ='Object({NODE_ENV:"production"';
    for var in $ALL_ENV
    do
        # we just want environment variables related to react
        if [[ $var == 'NODE_ENV' || $var == 'PUBLIC_URL' || $var == REACT_APP* ]]
        then
            if [[ NEW_OBJ != 'Object({NODE_ENV:"production"' ]]
            then 
                NEW_OBJ+=','
            fi
            NEW_OBJ+="$var:\"`printenv $var`\""
        fi
    done
    # NEW_OBJ+='})';

}

get_react_environment_vars
# escape / cause it messes up replace
NEW_OBJ=${NEW_OBJ//"/"/"\/"}

MAIN_JS=$(find /usr/share/nginx/html/static/js/main.*js)

# check if there is an original file and start from that as replace assumes to find the original form of environment variables
ORG_MAIN_JS=$(find /usr/share/nginx/html/static/js/main.*js.original)
if [[ ! -z $ORG_MAIN_JS ]]
then 
    echo "Getting the original js file"
    cp "$MAIN_JS".original "$MAIN_JS"
fi
# make a copy of the mainjs so we can always go back to original
cp "$MAIN_JS" "$MAIN_JS".original

OLD_OBJ="Object({NODE_ENV:\"production\",PUBLIC_URL:\"\""
sed -i -e "s/$OLD_OBJ/$NEW_OBJ/g" "$MAIN_JS"
echo "Replaced main.js file environment $OLD_OBJ with $NEW_OBJ"

MAIN_JS=$(find /usr/share/nginx/html/static/js/2.*js)
# check if there is an original file and start from that as replace assumes to find the original form of environment variables
ORG_MAIN_JS=$(find /usr/share/nginx/html/static/js/2.*js.original)
if [[ ! -z $ORG_MAIN_JS ]]
then 
    echo "Getting the original js file"
    cp "$MAIN_JS".original "$MAIN_JS"
fi
# make a copy of the mainjs so we can always go back to original
cp "$MAIN_JS" "$MAIN_JS".original

OLD_OBJ="Object({NODE_ENV:\"production\",PUBLIC_URL:\"\""
sed -i -e "s/$OLD_OBJ/$NEW_OBJ/g" "$MAIN_JS"
echo "Replaced 2.js file environment $OLD_OBJ with $NEW_OBJ"

# Runtime overrides for keycloak.json and config.json (fetched by the app at load time).
# REACT_APP_* values are not reliably baked into the bundle, so the container
# writes them into keycloak.json at startup instead.
KC_JSON=/usr/share/nginx/html/keycloak.json

# set_json_string FILE KEY VALUE: replace KEY's value if present, otherwise add it.
# Leaves FILE untouched if anything fails.
set_json_string() {
    local file="$1" key="$2" value="$3" tmp esc
    tmp=$(mktemp)
    if grep -qE "\"$key\"[[:space:]]*:" "$file"; then
        # # is the sed delimiter; escape \, & and # in the replacement
        esc=$(printf '%s' "$value" | sed -e 's/[\\&#]/\\&/g')
        sed -E "s#\"$key\"[[:space:]]*:[[:space:]]*(\"[^\"]*\"|[^,}[:space:]]+)#\"$key\": \"$esc\"#" "$file" > "$tmp" || { rm -f "$tmp"; return 1; }
    else
        # insert as the first member, right after the opening brace
        LINE="  \"$key\": \"$value\"," awk '!done && /\{/ { print; print ENVIRON["LINE"]; done=1; next } { print }' "$file" > "$tmp" || { rm -f "$tmp"; return 1; }
    fi
    [[ -s "$tmp" ]] && cat "$tmp" > "$file"
    rm -f "$tmp"
}

# If the image/volume has no keycloak.json, start from a minimal one.
if [[ ! -f "$KC_JSON" ]]; then
    echo "keycloak.json not found, creating it"
    cat > "$KC_JSON" <<'JSON'
{
  "realm": "ePad",
  "auth-server-url": "",
  "ssl-required": "external",
  "resource": "epad-auth",
  "public-client": true,
  "confidential-port": 0
}
JSON
fi

[[ -n "$REACT_APP_AUTH_URL" ]]      && set_json_string "$KC_JSON" "auth-server-url" "$REACT_APP_AUTH_URL"
[[ -n "$REACT_APP_AUTH_REALM" ]]    && set_json_string "$KC_JSON" "realm" "$REACT_APP_AUTH_REALM"
[[ -n "$REACT_APP_AUTH_RESOURCE" ]] && set_json_string "$KC_JSON" "resource" "$REACT_APP_AUTH_RESOURCE"
[[ -n "$REACT_APP_PKCE" ]]          && set_json_string "$KC_JSON" "pkce" "$REACT_APP_PKCE"
[[ -n "$REACT_APP_SSO" ]]           && set_json_string "$KC_JSON" "sso" "$REACT_APP_SSO"
echo "keycloak.json now:"; cat "$KC_JSON"

# Same for config.json (backend / WADO urls etc.), which App.js also fetches at load time.
CONFIG_JSON=/usr/share/nginx/html/config.json
if [[ ! -f "$CONFIG_JSON" ]]; then
    echo "config.json not found, creating it"
    printf '{\n  "mode": "lite"\n}\n' > "$CONFIG_JSON"
fi

[[ -n "$REACT_APP_MODE" ]]             && set_json_string "$CONFIG_JSON" "mode" "$REACT_APP_MODE"
[[ -n "$REACT_APP_API_URL" ]]          && set_json_string "$CONFIG_JSON" "apiUrl" "$REACT_APP_API_URL"
[[ -n "$REACT_APP_WADO_URL" ]]         && set_json_string "$CONFIG_JSON" "wadoUrl" "$REACT_APP_WADO_URL"
[[ -n "$REACT_APP_AUTH_MODE" ]]        && set_json_string "$CONFIG_JSON" "authMode" "$REACT_APP_AUTH_MODE"
[[ -n "$REACT_APP_MAX_PORT" ]]         && set_json_string "$CONFIG_JSON" "maxPort" "$REACT_APP_MAX_PORT"
[[ -n "$REACT_APP_DEFAULT_AIM_NAME" ]] && set_json_string "$CONFIG_JSON" "defaultAimName" "$REACT_APP_DEFAULT_AIM_NAME"
[[ -n "$REACT_APP_FEEDBACK" ]]         && set_json_string "$CONFIG_JSON" "feedback" "$REACT_APP_FEEDBACK"
echo "config.json now:"; cat "$CONFIG_JSON"

exec "$@"


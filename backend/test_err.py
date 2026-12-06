import urllib.error
import urllib.request

SUBSCRIPTION_SESSION_URL = (
    "http://127.0.0.1:8000/api/stripe/create-subscription-session?usuario_id=1"
)


def probe_subscription_session() -> None:
    request = urllib.request.Request(SUBSCRIPTION_SESSION_URL, method="POST")
    try:
        with urllib.request.urlopen(request) as response:
            print("SUCCESS", response.read().decode())
    except urllib.error.HTTPError as exc:
        print("ERROR", exc.code, exc.read().decode())
    except Exception as exc:
        print("EXCEPTION", str(exc))


if __name__ == "__main__":
    probe_subscription_session()

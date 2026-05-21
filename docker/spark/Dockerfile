FROM dockerhub.azk8s.cn/library/openjdk:11-jre-slim

ENV SPARK_VERSION=3.5.1
ENV HADOOP_VERSION=3
ENV SPARK_HOME=/opt/spark
ENV PATH=$PATH:$SPARK_HOME/bin:$SPARK_HOME/sbin
ENV JAVA_HOME=/usr/local/openjdk-11

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    net-tools \
    procps \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Download Spark
RUN curl -fsSL \
    https://mirrors.huaweicloud.com/apache/spark/spark-${SPARK_VERSION}/spark-${SPARK_VERSION}-bin-hadoop${HADOOP_VERSION}.tgz \
    -o /tmp/spark.tgz && \
    tar -xzf /tmp/spark.tgz -C /opt && \
    mv /opt/spark-${SPARK_VERSION}-bin-hadoop${HADOOP_VERSION} ${SPARK_HOME} && \
    rm /tmp/spark.tgz

# Spark 3.5.1-bin-hadoop3 already includes Hive jars
COPY spark-defaults.conf ${SPARK_HOME}/conf/

EXPOSE 8080 7077 8888 8081 8082

CMD ["bash"]
